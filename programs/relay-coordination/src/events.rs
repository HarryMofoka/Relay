use anchor_lang::prelude::*;
use crate::state::{ExecutionOutcome, WorkflowStatus};

#[event]
pub struct WorkflowCreated {
    pub workflow: Pubkey,
    pub owner: Pubkey,
    pub workflow_id: [u8; 16],
    pub definition_hash: [u8; 32],
    pub definition_version: u32,
    pub created_at: i64,
}

#[event]
pub struct WorkflowDefinitionUpdated {
    pub workflow: Pubkey,
    pub owner: Pubkey,
    pub definition_hash: [u8; 32],
    pub definition_version: u32,
    pub updated_at: i64,
}

#[event]
pub struct ExecutorAuthorized {
    pub workflow: Pubkey,
    pub executor: Pubkey,
    pub permission: Pubkey,
    pub authorized_at: i64,
}

#[event]
pub struct ExecutorStatusUpdated {
    pub workflow: Pubkey,
    pub executor: Pubkey,
    pub permission: Pubkey,
    pub is_active: bool,
    pub timestamp: i64,
}

#[event]
pub struct WorkflowStatusUpdated {
    pub workflow: Pubkey,
    pub owner: Pubkey,
    pub previous_status: WorkflowStatus,
    pub new_status: WorkflowStatus,
    pub updated_at: i64,
}

#[event]
pub struct ExecutionAttested {
    pub workflow: Pubkey,
    pub attestation: Pubkey,
    pub executor: Pubkey,
    pub task_id_hash: [u8; 32],
    pub attempt: u32,
    pub definition_version: u32,
    pub result_hash: [u8; 32],
    pub evidence_hash: [u8; 32],
    pub outcome: ExecutionOutcome,
    pub recorded_at: i64,
}
