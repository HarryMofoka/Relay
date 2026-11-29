use anchor_lang::prelude::*;

pub const SEED_WORKFLOW: &[u8] = b"workflow";
pub const SEED_EXECUTOR: &[u8] = b"executor";
pub const SEED_ATTESTATION: &[u8] = b"attestation";

/// Exact approved 5-state on-chain workflow lifecycle enum.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum WorkflowStatus {
    Draft,
    Active,
    Paused,
    Completed,
    Cancelled,
}

impl WorkflowStatus {
    pub fn is_terminal(self) -> bool {
        matches!(self, WorkflowStatus::Completed | WorkflowStatus::Cancelled)
    }

    pub fn can_transition_to(self, next: WorkflowStatus) -> bool {
        use WorkflowStatus::*;
        matches!(
            (self, next),
            (Draft, Active | Cancelled)
                | (Active, Paused | Completed | Cancelled)
                | (Paused, Active | Cancelled)
        )
    }
}

/// Exact approved execution attestation outcome enum.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum ExecutionOutcome {
    Success,
    Failure,
}

/// One PDA per workflow: seeds = ["workflow", owner, workflow_id]
/// Total account size: 8 (Anchor discriminator) + 102 = 110 bytes.
#[account]
#[derive(InitSpace)]
pub struct WorkflowAccount {
    pub owner: Pubkey,
    pub workflow_id: [u8; 16],
    pub definition_hash: [u8; 32],
    pub definition_version: u32,
    pub status: WorkflowStatus,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

/// One PDA per executor per workflow: seeds = ["executor", workflow, executor]
/// Revoked accounts are retained on-chain and may be reactivated by the workflow owner.
/// Total account size: 8 (Anchor discriminator) + 82 = 90 bytes.
#[account]
#[derive(InitSpace)]
pub struct ExecutorPermission {
    pub workflow: Pubkey,
    pub executor: Pubkey,
    pub is_active: bool,
    pub authorized_at: i64,
    pub revoked_at: i64,
    pub bump: u8,
}

/// One immutable PDA per (workflow, task_id_hash, attempt):
/// seeds = ["attestation", workflow, task_id_hash, attempt.to_le_bytes()]
/// Proves cryptographically that an authorized signing key recorded a result/evidence commitment;
/// does not independently prove off-chain truth of arbitrary external side effects.
/// Total account size: 8 (Anchor discriminator) + 178 = 186 bytes.
#[account]
#[derive(InitSpace)]
pub struct ExecutionAttestation {
    pub workflow: Pubkey,
    pub task_id_hash: [u8; 32],
    pub attempt: u32,
    pub executor: Pubkey,
    pub definition_version: u32,
    pub result_hash: [u8; 32],
    pub evidence_hash: [u8; 32],
    pub outcome: ExecutionOutcome,
    pub recorded_at: i64,
    pub bump: u8,
}
