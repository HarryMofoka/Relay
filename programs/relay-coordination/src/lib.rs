use anchor_lang::prelude::*;

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;
use state::{ExecutionOutcome, WorkflowStatus};

declare_id!("Re1ayCoord111111111111111111111111111111111");

#[program]
pub mod relay_coordination {
    use super::*;

    pub fn create_workflow(
        ctx: Context<CreateWorkflow>,
        workflow_id: [u8; 16],
        definition_hash: [u8; 32],
    ) -> Result<()> {
        instructions::create_workflow::handler(ctx, workflow_id, definition_hash)
    }

    pub fn update_workflow_definition(
        ctx: Context<UpdateWorkflowDefinition>,
        new_definition_hash: [u8; 32],
    ) -> Result<()> {
        instructions::update_workflow_definition::handler(ctx, new_definition_hash)
    }

    pub fn authorize_executor(ctx: Context<AuthorizeExecutor>) -> Result<()> {
        instructions::authorize_executor::handler(ctx)
    }

    pub fn set_executor_active(ctx: Context<SetExecutorActive>, is_active: bool) -> Result<()> {
        instructions::set_executor_active::handler(ctx, is_active)
    }

    pub fn set_workflow_status(
        ctx: Context<SetWorkflowStatus>,
        new_status: WorkflowStatus,
    ) -> Result<()> {
        instructions::set_workflow_status::handler(ctx, new_status)
    }

    pub fn record_execution(
        ctx: Context<RecordExecution>,
        task_id_hash: [u8; 32],
        attempt: u32,
        definition_version: u32,
        result_hash: [u8; 32],
        evidence_hash: [u8; 32],
        outcome: ExecutionOutcome,
    ) -> Result<()> {
        instructions::record_execution::handler(
            ctx,
            task_id_hash,
            attempt,
            definition_version,
            result_hash,
            evidence_hash,
            outcome,
        )
    }
}
