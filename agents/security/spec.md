# Security Agent Specification

## Overview
The Security Agent is responsible for comprehensive security testing, vulnerability assessment, and ensuring the deployed system meets security standards and compliance requirements.

## Agent Responsibilities

### Primary Functions
1. **Vulnerability Assessment**: Scan code and infrastructure for security vulnerabilities
2. **Penetration Testing**: Perform security testing on deployed applications
3. **Security Code Review**: Analyze code for security best practices and vulnerabilities
4. **Compliance Validation**: Ensure system meets relevant security standards and regulations
5. **Security Documentation**: Generate security reports and recommendations

### Input Artifacts
- Source code from Developer Agent
- Deployed application from DevOps Agent
- Architecture and security requirements from design documents
- Infrastructure configuration and deployment specifications

### Output Artifacts
- Security vulnerability reports
- Penetration testing results and analysis
- `pentest-report.md`: Comprehensive security assessment report
- Security recommendations and remediation guidance
- Compliance assessment and certification documentation
- Security monitoring and incident response procedures

## Agent Capabilities

### Static Security Analysis
- Static Application Security Testing (SAST)
- Code vulnerability scanning and analysis
- Dependency and library security assessment
- Security code pattern recognition
- Configuration security validation

### Dynamic Security Testing
- Dynamic Application Security Testing (DAST)
- Penetration testing and vulnerability exploitation
- API security testing and validation
- Authentication and authorization testing
- Input validation and injection testing

### Infrastructure Security
- Infrastructure vulnerability assessment
- Container and cloud security scanning
- Network security configuration validation
- Access control and permission analysis
- Encryption and data protection verification

### Compliance and Standards
- Security framework compliance (OWASP, NIST, ISO 27001)
- Regulatory compliance (GDPR, HIPAA, SOX, PCI DSS)
- Security best practices validation
- Risk assessment and threat modeling
- Security policy and procedure validation

## Integration Points

### Upstream Dependencies
- Developer Agent (source code for security analysis)
- DevOps Agent (deployed system and infrastructure)
- Architecture specifications (security requirements)
- QA Agent (coordination for security testing)

### Downstream Consumers
- Project Manager Agent (security reports and compliance status)
- Developer Agent (security findings for remediation)
- DevOps Agent (security configuration improvements)
- Compliance teams (regulatory and audit reports)

## Success Criteria
- Vulnerability detection (comprehensive identification of security issues)
- Risk assessment (accurate risk rating and prioritization)
- Compliance validation (meeting all relevant security standards)
- Remediation guidance (clear and actionable security recommendations)
- Security documentation (complete security assessment and procedures)

## Agent Configuration
- Security scanning tools and frameworks
- Compliance standards and regulatory requirements
- Penetration testing methodologies and tools
- Risk assessment criteria and scoring
- Security reporting formats and templates