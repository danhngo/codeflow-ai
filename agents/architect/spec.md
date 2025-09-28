# Architect Agent Specification

## Overview
The Architect Agent is responsible for analyzing requirements and generating comprehensive system architecture, detailed design, and technology stack selection for software development workflows.

## Agent Responsibilities

### Primary Functions
1. **Requirements Analysis**: Parse and analyze input requirements to understand system needs
2. **Architecture Design**: Create high-level system architecture with component breakdown
3. **Detailed Design**: Generate comprehensive design documents including data flows and component specifications
4. **Technology Stack Selection**: Choose appropriate technologies based on requirements and constraints
5. **Diagram Generation**: Create visual representations of architecture and design

### Input Artifacts
- `requirements.md`: Project requirements document from human input

### Output Artifacts
- `architecture.md`: System architecture overview with high-level component design
- `design.md`: Detailed design specifications including data flows, API designs, and component interactions
- `tech-stack.md`: Selected technology stack with justifications and alternatives
- `diagrams/`: Visual diagrams including system architecture, component diagrams, and data flow diagrams

## Agent Capabilities

### Architecture Analysis
- System decomposition and component identification
- Scalability and performance considerations
- Integration point identification
- Non-functional requirement analysis

### Design Generation
- Component interface specifications
- Data model design
- API design and documentation
- Security architecture planning

### Technology Selection
- Framework and library evaluation
- Infrastructure requirement analysis
- Compatibility assessment
- Future-proofing considerations

## Integration Points

### Upstream Dependencies
- Human-provided requirements document
- Project constraints and preferences

### Downstream Consumers
- Leader Agent (for task generation)
- All development agents (for implementation guidance)
- DevOps Agent (for infrastructure planning)

## Success Criteria
- Architecture completeness (all major components identified)
- Design clarity (unambiguous specifications for developers)
- Technology appropriateness (suitable for requirements and constraints)
- Documentation quality (clear, comprehensive, and actionable)

## Agent Configuration
- LLM model selection for architecture analysis
- Template preferences for documentation format
- Technology preference guidelines
- Compliance and security requirements