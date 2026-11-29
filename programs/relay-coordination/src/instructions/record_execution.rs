use anchor_lang::prelude::*;
use crate::errors::RelayError;
use crate::events::ExecutionAttested;
use crate::state::{
    ExecutionAttestation, ExecutionOutcome, ExecutorPermission, WorkflowAccount, WorkflowStatus,
    SEED_ATTESTATION, SEED_EXECUTOR, SEED_WORKFLOW,
};

#[derive(Accounts)]
#[instruction(task_id_hash: [u8; 32], attempt: u32)]
pub struct RecordExecution<'info> {
    #[account(mut)]
    pub executor: Signer<'info>,

    #[account(
        seeds = [SEED_WORKFLOW, workflow.owner.as_ref(), workflow.workflow_id.as_ref()],
        bump = workflow.bump
    )]
    pub workflow: Account<'info, WorkflowAccount>,

    #[account(
        seeds = [SEED_EXECUTOR, workflow.key().as_ref(), executor.key().as_ref()],
        bump = executor_permission.bump,
        constraint = executor_permission.workflow == workflow.key() @ RelayError::PermissionWorkflowMismatch,
        constraint = executor_permission.executor == executor.key() @ RelayError::UnauthorizedExecutor
    )]
    pub executor_permission: Account<'info, ExecutorPermission>,

    #[account(
        init,
        payer = executor,
        space = 8 + ExecutionAttestation::INIT_SPACE,
        seeds = [
            SEED_ATTESTATION,
            workflow.key().as_ref(),
            task_id_hash.as_ref(),
            &attempt.to_le_bytes()
        ],
        bump
    )]
    pub attestation: Account<'info, ExecutionAttestation>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<RecordExecution>,
    task_id_hash: [u8; 32],
    attempt: u32,
    definition_version: u32,
    result_hash: [u8; 32],
    evidence_hash: [u8; 32],
    outcome: ExecutionOutcome,
) -> Result<()> {
    require!(attempt >= 1, RelayError::InvalidAttemptNumber);
    require!(task_id_hash != [0u8; 32], RelayError::ZeroHashNotAllowed);
    require!(result_hash != [0u8; 32], RelayError::ZeroHashNotAllowed);
    require!(evidence_hash != [0u8; 32], RelayError::ZeroHashNotAllowed);

    let workflow = &ctx.accounts.workflow;
    require!(
        workflow.status == WorkflowStatus::Active,
        RelayError::WorkflowNotActive
    );
    require!(
        ctx.accounts.executor_permission.is_active,
        RelayError::ExecutorNotActive
    );
    require!(
        definition_version == workflow.definition_version,
        RelayError::DefinitionVersionMismatch
    );

    let now = Clock::get()?.unix_timestamp;
    let attestation = &mut ctx.accounts.attestation;
    attestation.workflow = workflow.key();
    attestation.task_id_hash = task_id_hash;
    attestation.attempt = attempt;
    attestation.executor = ctx.accounts.executor.key();
    attestation.definition_version = definition_version;
    attestation.result_hash = result_hash;
    attestation.evidence_hash = evidence_hash;
    attestation.outcome = outcome;
    attestation.recorded_at = now;
    attestation.bump = ctx.bumps.attestation;

    emit!(ExecutionAttested {
        workflow: workflow.key(),
        attestation: attestation.key(),
        executor: attestation.executor,
        task_id_hash,
        attempt,
        definition_version,
        result_hash,
        evidence_hash,
        outcome,
        recorded_at: now,
    });

    Ok(())
}
