use anchor_lang::prelude::*;
use crate::errors::RelayError;
use crate::events::ExecutorAuthorized;
use crate::state::{ExecutorPermission, WorkflowAccount, SEED_EXECUTOR, SEED_WORKFLOW};

#[derive(Accounts)]
pub struct AuthorizeExecutor<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        seeds = [SEED_WORKFLOW, workflow.owner.as_ref(), workflow.workflow_id.as_ref()],
        bump = workflow.bump,
        has_one = owner @ RelayError::UnauthorizedOwner
    )]
    pub workflow: Account<'info, WorkflowAccount>,

    /// CHECK: Public key identity of the executor signing authority being authorized.
    pub executor: UncheckedAccount<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + ExecutorPermission::INIT_SPACE,
        seeds = [SEED_EXECUTOR, workflow.key().as_ref(), executor.key().as_ref()],
        bump
    )]
    pub executor_permission: Account<'info, ExecutorPermission>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<AuthorizeExecutor>) -> Result<()> {
    let workflow = &ctx.accounts.workflow;
    require!(!workflow.status.is_terminal(), RelayError::WorkflowTerminal);
    // Reject the default/all-zero SystemProgram pubkey as an executor signing authority.
    require!(
        ctx.accounts.executor.key() != Pubkey::default(),
        RelayError::InvalidExecutorPubkey
    );

    let now = Clock::get()?.unix_timestamp;
    let permission = &mut ctx.accounts.executor_permission;
    permission.workflow = workflow.key();
    permission.executor = ctx.accounts.executor.key();
    permission.is_active = true;
    permission.authorized_at = now;
    permission.revoked_at = 0;
    permission.bump = ctx.bumps.executor_permission;

    emit!(ExecutorAuthorized {
        workflow: workflow.key(),
        executor: permission.executor,
        permission: permission.key(),
        authorized_at: now,
    });

    Ok(())
}
