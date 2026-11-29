use std::cmp::Ordering;

use serde_json::Value;
use sha2::{Digest, Sha256};
use uuid::Uuid;

pub const DOMAIN_WORKFLOW_V1: &str = "RELAY:WORKFLOW:V1";
#[allow(dead_code)]
pub const DOMAIN_TASK_V1: &str = "RELAY:TASK:V1";
#[allow(dead_code)]
pub const DOMAIN_RESULT_V1: &str = "RELAY:RESULT:V1";
#[allow(dead_code)]
pub const DOMAIN_EVIDENCE_V1: &str = "RELAY:EVIDENCE:V1";

/// Deterministic RFC 8785 §3.2.3 UTF-16 code-unit comparator matching JS `<` / `>`.
pub fn cmp_utf16(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

/// Deterministic RFC 8785-compatible canonical JSON serialization matching `src/lib/canonical/hash.ts`.
pub fn canonicalize_json(value: &Value) -> String {
    match value {
        Value::Null => "null".to_string(),
        Value::Bool(b) => if *b { "true" } else { "false" }.to_string(),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                return i.to_string();
            }
            if let Some(u) = n.as_u64() {
                return u.to_string();
            }
            if let Some(f) = n.as_f64() {
                if f == 0.0 {
                    return "0".to_string();
                }
                // Match JavaScript JSON.stringify for exact integral floats within IEEE-754 safe bounds.
                if f.fract() == 0.0 && f.abs() <= 9_007_199_254_740_991.0 {
                    return format!("{f:.0}");
                }
            }
            let raw = n.to_string();
            if let Some((mantissa, exp)) = raw.split_once('e') {
                if !exp.starts_with('+') && !exp.starts_with('-') {
                    return format!("{mantissa}e+{exp}");
                }
            }
            raw
        }
        Value::String(s) => serde_json::to_string(s).unwrap_or_else(|_| "\"\"".to_string()),
        Value::Array(items) => {
            let parts: Vec<String> = items.iter().map(canonicalize_json).collect();
            format!("[{}]", parts.join(","))
        }
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort_by(|a, b| cmp_utf16(a, b));
            let parts: Vec<String> = keys
                .into_iter()
                .map(|k| {
                    let key_json = serde_json::to_string(k).unwrap_or_else(|_| "\"\"".to_string());
                    format!("{}:{}", key_json, canonicalize_json(&map[k]))
                })
                .collect();
            format!("{{{}}}", parts.join(","))
        }
    }
}

/// Computes `SHA-256( ASCII(domain) || 0x00 || UTF-8(canonical_json(payload)) )`.
pub fn domain_sha256_bytes(domain: &str, payload: &Value) -> [u8; 32] {
    let canonical = canonicalize_json(payload);
    let mut hasher = Sha256::new();
    hasher.update(domain.as_bytes());
    hasher.update([0u8]);
    hasher.update(canonical.as_bytes());
    let digest = hasher.finalize();
    let mut out = [0u8; 32];
    out.copy_from_slice(&digest);
    out
}

pub fn domain_sha256_hex(domain: &str, payload: &Value) -> String {
    hex::encode(domain_sha256_bytes(domain, payload))
}

#[allow(dead_code)]
pub fn uuid_to_bytes16(id: Uuid) -> [u8; 16] {
    *id.as_bytes()
}

#[allow(dead_code)]
pub fn hash_task_identity(workflow_id: Uuid, task_id: Uuid) -> [u8; 32] {
    let payload = serde_json::json!({
        "task_id": task_id.to_string().to_lowercase(),
        "workflow_id": workflow_id.to_string().to_lowercase(),
    });
    domain_sha256_bytes(DOMAIN_TASK_V1, &payload)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn canonicalizes_object_keys_deterministically() {
        let a = json!({ "b": 1, "a": { "z": true, "m": [3, 2, 1] } });
        let b = json!({ "a": { "m": [3, 2, 1], "z": true }, "b": 1 });
        assert_eq!(canonicalize_json(&a), canonicalize_json(&b));
        assert_eq!(
            domain_sha256_hex(DOMAIN_WORKFLOW_V1, &a),
            domain_sha256_hex(DOMAIN_WORKFLOW_V1, &b)
        );
    }

    #[test]
    fn canonicalizes_whole_floats_and_negative_zero_like_js() {
        let v = json!({ "neg": -0.0, "whole": 1.0, "frac": 1.5 });
        assert_eq!(canonicalize_json(&v), r#"{"frac":1.5,"neg":0,"whole":1}"#);
    }

    #[test]
    fn enforces_domain_separation() {
        let payload = json!({ "id": "same" });
        assert_ne!(
            domain_sha256_hex(DOMAIN_WORKFLOW_V1, &payload),
            domain_sha256_hex(DOMAIN_TASK_V1, &payload)
        );
        assert_ne!(
            domain_sha256_hex(DOMAIN_RESULT_V1, &payload),
            domain_sha256_hex(DOMAIN_EVIDENCE_V1, &payload)
        );
    }
}
