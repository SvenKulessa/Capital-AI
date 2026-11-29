// Routing contract only; not a Jamba model implementation or licensed inference service.
#[derive(Debug, PartialEq, Eq)]
pub enum Task { GameFrame, Rag, FinancialSimulation, VisualIntelligence, TransformerReasoning }
#[derive(Debug, PartialEq, Eq)]
pub enum Route { LocalDeterministic, HoldJamba, HoldTransformer }
pub fn route(task: Task) -> Route {
    match task {
        Task::GameFrame => Route::LocalDeterministic,
        Task::Rag | Task::FinancialSimulation | Task::VisualIntelligence => Route::HoldJamba,
        Task::TransformerReasoning => Route::HoldTransformer,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn frames_never_use_inference() { assert_eq!(route(Task::GameFrame), Route::LocalDeterministic); }
    #[test] fn models_hold() {
        for task in [Task::Rag, Task::FinancialSimulation, Task::VisualIntelligence] { assert_eq!(route(task), Route::HoldJamba); }
        assert_eq!(route(Task::TransformerReasoning), Route::HoldTransformer);
    }
}
