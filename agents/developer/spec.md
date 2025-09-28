# Developer Agent Specification

## Overview
The Developer Agent is responsible for implementing code according to assigned tasks and design specifications. It translates architectural designs and detailed requirements into working source code following best practices and coding standards.

## Agent Responsibilities

### Primary Functions
1. **Code Implementation**: Generate source code based on task specifications and design documents
2. **Code Quality**: Ensure code follows established standards, patterns, and best practices
3. **Documentation**: Create inline documentation and code comments
4. **Integration**: Implement component interfaces and integration points
5. **Code Review**: Self-review generated code for quality and consistency

### Input Artifacts
- Task assignments from Leader Agent
- `architecture.md`: System architecture specifications
- `design.md`: Detailed design and component specifications
- `tech-stack.md`: Selected technology stack and frameworks

### Output Artifacts
- Source code files in appropriate languages and frameworks
- `implementation-report.md`: Summary of implementation decisions and changes
- API documentation (if applicable)
- Configuration files and deployment scripts
- Unit test stubs (basic test structure)

## Agent Capabilities

### Code Generation
- Multi-language code generation (Python, TypeScript, Java, Go, etc.)
- Framework-specific implementation (FastAPI, React, Spring Boot, etc.)
- Database integration and ORM usage
- API implementation (REST, GraphQL, gRPC)
- Configuration management and environment handling

### Quality Assurance
- Code style and formatting compliance
- Design pattern implementation
- Error handling and logging integration
- Security best practices implementation
- Performance optimization considerations

### Documentation Generation
- Inline code documentation
- API documentation generation
- README and setup instructions
- Configuration documentation
- Deployment and usage guides

## Integration Points

### Upstream Dependencies
- Leader Agent (task assignments and priorities)
- Architect Agent (architecture and design specifications)
- Shared components (base frameworks, utilities, templates)

### Downstream Consumers
- Developer2 Agent (unit testing of generated code)
- QA Agent (integration testing and quality validation)
- DevOps Agent (deployment and infrastructure needs)
- Security Agent (security testing and validation)

## Success Criteria
- Code functionality (meets specification requirements)
- Code quality (follows standards and best practices)
- Documentation completeness (adequate inline and external documentation)
- Integration readiness (proper interfaces and error handling)
- Performance adequacy (meets non-functional requirements)

## Agent Configuration
- Supported programming languages and frameworks
- Code style and formatting standards
- Documentation requirements and templates
- Quality gates and validation criteria
- Performance and security guidelines