use anchor_lang::prelude::*;
use crate::errors::RelayError;
use crate::events::WorkflowDefinitionUpdated;
use crate::state::{WorkflowAccount, WorkflowStatus, SEED_WORKFLOW};

#[derive(Accounts)]
pub struct UpdateWorkflowDefinition<'info> {
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [SEED_WORKFLOW, workflow.owner.as_ref(), workflow.workflow_id.as_ref()],
        bump = workflow.bump,
        has_one = owner @ RelayError::UnauthorizedOwner
    )]
    pub workflow: Account<'info, WorkflowAccount>,
}

pub fn handler(
    ctx: Context<UpdateWorkflowDefinition>,
    new_definition_hash: [u8; 32],
) -> Result<()> {
    require!(new_definition_hash != [0u8; 32], RelayError::ZeroHashNotAllowed);

    let workflow = &mut ctx.accounts.workflow;
    require!(
        workflow.status == WorkflowStatus::Draft,
        RelayError::WorkflowNotDraft
    );

    let next_version = workflow
        .definition_version
        .checked_add(1)
        .ok_or(RelayError::ArithmeticOverflow)?;
    let now = Clock::get()?.unix_timestamp;

    workflow.definition_hash = new_definition_hash;
    workflow.definition_version = next_version;
    workflow.updated_at = now;

    emit!(WorkflowDefinitionUpdated {
        workflow: workflow.key(),
        owner: workflow.owner,
        definition_hash: new_definition_hash,
        definition_version: next_version,
        updated_at: now,
    });

    Ok(())
}
