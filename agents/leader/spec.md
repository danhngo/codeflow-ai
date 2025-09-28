# Leader Agent Specification

## Overview
The Leader Agent is responsible for analyzing architectural designs and breaking them down into actionable development tasks. It acts as the project management interface between high-level design and implementation, ensuring work is properly organized, prioritized, and assigned.

## Agent Responsibilities

### Primary Functions
1. **Task Decomposition**: Break down architecture and design into granular, actionable development tasks
2. **Work Planning**: Create comprehensive project plans with timelines and dependencies
3. **Resource Allocation**: Assign tasks to appropriate agent types based on skills and availability
4. **Priority Management**: Establish task priorities based on dependencies and business value
5. **Progress Tracking**: Monitor task completion and adjust plans as needed

### Input Artifacts
- `architecture.md`: System architecture from Architect Agent
- `design.md`: Detailed design specifications from Architect Agent
- `tech-stack.md`: Technology stack selections from Architect Agent

### Output Artifacts
- `tasks.md`: Comprehensive task breakdown with assignments and priorities
- `project-plan.md`: Project timeline with milestones and dependencies
- `resource-allocation.md`: Agent assignments and capacity planning
- `task-dependencies.json`: Machine-readable dependency graph

## Agent Capabilities

### Task Analysis and Decomposition
- Component-level task identification
- Feature-based work breakdown
- Cross-cutting concern identification (security, testing, documentation)
- Estimation and sizing of development effort

### Project Planning
- Dependency analysis and critical path identification
- Timeline generation with realistic estimates
- Milestone definition and tracking
- Risk identification and mitigation planning

### Resource Management
- Agent skill assessment and matching
- Workload balancing across available agents
- Capacity planning and scaling recommendations
- Specialization-based task routing

### Workflow Orchestration
- Task sequencing and parallel execution planning
- Integration point coordination
- Quality gate definition and placement
- Rollback and recovery procedure definition

## Integration Points

### Upstream Dependencies
- Architect Agent outputs (architecture, design, tech stack)
- Project constraints and preferences
- Available agent pool and capabilities

### Downstream Consumers
- Developer Agents (implementation tasks)
- QA Agent (testing requirements)
- DevOps Agent (deployment and infrastructure tasks)
- Security Agent (security testing requirements)

## Success Criteria
- Task completeness (all design elements covered)
- Task granularity (appropriate size for implementation)
- Dependency accuracy (correct sequencing and relationships)
- Resource utilization (efficient agent allocation)
- Timeline feasibility (realistic estimates and scheduling)

## Agent Configuration
- Task sizing methodology and standards
- Agent capability matrix and specializations
- Project estimation models and historical data
- Priority weighting factors and business rules