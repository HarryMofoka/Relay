use anchor_lang::prelude::*;
use crate::errors::RelayError;
use crate::events::ExecutorStatusUpdated;
use crate::state::{ExecutorPermission, WorkflowAccount, SEED_EXECUTOR, SEED_WORKFLOW};

#[derive(Accounts)]
pub struct SetExecutorActive<'info> {
    pub owner: Signer<'info>,

    #[account(
        seeds = [SEED_WORKFLOW, workflow.owner.as_ref(), workflow.workflow_id.as_ref()],
        bump = workflow.bump,
        has_one = owner @ RelayError::UnauthorizedOwner
    )]
    pub workflow: Account<'info, WorkflowAccount>,

    #[account(
        mut,
        seeds = [SEED_EXECUTOR, workflow.key().as_ref(), executor_permission.executor.as_ref()],
        bump = executor_permission.bump,
        constraint = executor_permission.workflow == workflow.key() @ RelayError::PermissionWorkflowMismatch
    )]
    pub executor_permission: Account<'info, ExecutorPermission>,
}

pub fn handler(ctx: Context<SetExecutorActive>, is_active: bool) -> Result<()> {
    require!(
        !ctx.accounts.workflow.status.is_terminal(),
        RelayError::WorkflowTerminal
    );

    let now = Clock::get()?.unix_timestamp;
    let permission = &mut ctx.accounts.executor_permission;
    permission.is_active = is_active;

    if is_active {
        permission.authorized_at = now;
        permission.revoked_at = 0;
    } else {
        permission.revoked_at = now;
    }

    emit!(ExecutorStatusUpdated {
        workflow: ctx.accounts.workflow.key(),
        executor: permission.executor,
        permission: permission.key(),
        is_active,
        timestamp: now,
    });

    Ok(())
}
