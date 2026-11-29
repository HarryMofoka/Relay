use anchor_lang::prelude::*;
use crate::errors::RelayError;
use crate::events::WorkflowStatusUpdated;
use crate::state::{WorkflowAccount, WorkflowStatus, SEED_WORKFLOW};

#[derive(Accounts)]
pub struct SetWorkflowStatus<'info> {
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [SEED_WORKFLOW, workflow.owner.as_ref(), workflow.workflow_id.as_ref()],
        bump = workflow.bump,
        has_one = owner @ RelayError::UnauthorizedOwner
    )]
    pub workflow: Account<'info, WorkflowAccount>,
}

pub fn handler(ctx: Context<SetWorkflowStatus>, new_status: WorkflowStatus) -> Result<()> {
    let workflow = &mut ctx.accounts.workflow;
    require!(!workflow.status.is_terminal(), RelayError::WorkflowTerminal);
    require!(
        workflow.status.can_transition_to(new_status),
        RelayError::InvalidStatusTransition
    );

    let previous_status = workflow.status;
    let now = Clock::get()?.unix_timestamp;
    workflow.status = new_status;
    workflow.updated_at = now;

    emit!(WorkflowStatusUpdated {
        workflow: workflow.key(),
        owner: workflow.owner,
        previous_status,
        new_status,
        updated_at: now,
    });

    Ok(())
}
