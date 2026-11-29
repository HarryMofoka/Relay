use anchor_lang::prelude::*;

#[error_code]
pub enum RelayError {
    #[msg("Only the workflow owner may perform this action.")]
    UnauthorizedOwner,
    #[msg("Executor is not authorized for this workflow.")]
    UnauthorizedExecutor,
    #[msg("Executor permission is currently revoked or inactive.")]
    ExecutorNotActive,
    #[msg("Workflow definition may only be modified while in Draft status.")]
    WorkflowNotDraft,
    #[msg("Workflow must be Active to record execution attestations.")]
    WorkflowNotActive,
    #[msg("Workflow is in a terminal state (Completed or Cancelled) and cannot be modified.")]
    WorkflowTerminal,
    #[msg("Requested workflow status transition is not permitted.")]
    InvalidStatusTransition,
    #[msg("Provided definition_version does not match the current WorkflowAccount version.")]
    DefinitionVersionMismatch,
    #[msg("Execution attempt number must be greater than or equal to 1.")]
    InvalidAttemptNumber,
    #[msg("Cryptographic commitment hash cannot be all zeroes.")]
    ZeroHashNotAllowed,
    #[msg("Executor permission account does not belong to the target workflow.")]
    PermissionWorkflowMismatch,
    #[msg("Arithmetic overflow occurred while incrementing workflow version.")]
    ArithmeticOverflow,
    #[msg("Workflow identifier cannot be all zeroes.")]
    ZeroWorkflowIdNotAllowed,
    #[msg("Executor public key cannot be the default/system zero public key.")]
    InvalidExecutorPubkey,
}
