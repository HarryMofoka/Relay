use anchor_lang::prelude::*;
use crate::errors::RelayError;
use crate::events::WorkflowCreated;
use crate::state::{WorkflowAccount, WorkflowStatus, SEED_WORKFLOW};

#[derive(Accounts)]
#[instruction(workflow_id: [u8; 16])]
pub struct CreateWorkflow<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + WorkflowAccount::INIT_SPACE,
        seeds = [SEED_WORKFLOW, owner.key().as_ref(), workflow_id.as_ref()],
        bump
    )]
    pub workflow: Account<'info, WorkflowAccount>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<CreateWorkflow>,
    workflow_id: [u8; 16],
    definition_hash: [u8; 32],
) -> Result<()> {
    // Reject all-zero identifiers and hashes so uninitialized/default buffers never anchor valid PDAs.
    require!(workflow_id != [0u8; 16], RelayError::ZeroWorkflowIdNotAllowed);
    require!(definition_hash != [0u8; 32], RelayError::ZeroHashNotAllowed);

    let now = Clock::get()?.unix_timestamp;
    let workflow = &mut ctx.accounts.workflow;
    workflow.owner = ctx.accounts.owner.key();
    workflow.workflow_id = workflow_id;
    workflow.definition_hash = definition_hash;
    workflow.definition_version = 1;
    workflow.status = WorkflowStatus::Draft;
    workflow.created_at = now;
    workflow.updated_at = now;
    workflow.bump = ctx.bumps.workflow;

    emit!(WorkflowCreated {
        workflow: workflow.key(),
        owner: workflow.owner,
        workflow_id,
        definition_hash,
        definition_version: 1,
        created_at: now,
    });

    Ok(())
}
