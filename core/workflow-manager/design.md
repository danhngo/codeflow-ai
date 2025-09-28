# Workflow Manager Design

## Overview

The Workflow Manager is a critical component responsible for managing workflow templates, definitions, and execution plans within the multi-agent software development system. It handles workflow parsing, validation, composition, optimization, and provides the execution context for the LangGraph Engine.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Workflow Manager Core"
        TM[Template Manager]
        WP[Workflow Parser]
        WV[Workflow Validator]
        WC[Workflow Composer]
        WO[Workflow Optimizer]
        PM[Parameter Manager]
        DM[Dependency Manager]
    end
    
    subgraph "External Systems"
        TR[Template Repositories]
        DB[(PostgreSQL)]
        Cache[(Redis)]
        AR[Agent Registry]
    end
    
    subgraph "APIs"
        REST[REST API]
        GQL[GraphQL API]
        GRPC[gRPC API]
    end
    
    TM --> TR
    WP --> TM
    WV --> WP
    WC --> WV
    WO --> WC
    PM --> DB
    PM --> Cache
    DM --> AR
    
    REST --> TM
    REST --> WC
    GQL --> WV
    GRPC --> WO
```

## Core Components

### 1. Workflow Manager Core

#### 1.1 WorkflowManager Class

```python
from typing import Dict, List, Optional, Any, Union
from uuid import UUID
from enum import Enum
from dataclasses import dataclass, field
from abc import ABC, abstractmethod
import asyncio
import yaml
import json
from datetime import datetime

class WorkflowStatus(Enum):
    DRAFT = "draft"
    VALIDATED = "validated"
    ACTIVE = "active"
    DEPRECATED = "deprecated"
    ARCHIVED = "archived"

class StepType(Enum):
    AGENT = "agent"
    CONDITION = "condition"
    LOOP = "loop"
    PARALLEL = "parallel"
    SUBWORKFLOW = "subworkflow"
    CHECKPOINT = "checkpoint"

@dataclass
class WorkflowTemplate:
    """Workflow template definition with metadata."""
    id: str
    name: str
    version: str
    description: str
    author: str
    tags: List[str]
    parameters: Dict[str, Any]
    steps: List['WorkflowStep']
    dependencies: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    status: WorkflowStatus = WorkflowStatus.DRAFT

@dataclass
class WorkflowStep:
    """Individual workflow step definition."""
    id: str
    name: str
    type: StepType
    agent_type: Optional[str] = None
    inputs: Dict[str, Any] = field(default_factory=dict)
    outputs: Dict[str, Any] = field(default_factory=dict)
    parameters: Dict[str, Any] = field(default_factory=dict)
    dependencies: List[str] = field(default_factory=list)
    conditions: Dict[str, Any] = field(default_factory=dict)
    timeout: int = 300
    retry_policy: Dict[str, Any] = field(default_factory=dict)
    metadata: Dict[str, Any] = field(default_factory=dict)

@dataclass
class WorkflowDefinition:
    """Complete workflow definition for execution."""
    template_id: str
    instance_id: UUID
    name: str
    parameters: Dict[str, Any]
    steps: List[WorkflowStep]
    execution_plan: 'ExecutionPlan'
    created_at: datetime = field(default_factory=datetime.utcnow)
    status: WorkflowStatus = WorkflowStatus.DRAFT

class WorkflowManager:
    """Main workflow management orchestrator."""
    
    def __init__(
        self,
        template_manager: 'TemplateManager',
        workflow_parser: 'WorkflowParser',
        workflow_validator: 'WorkflowValidator',
        workflow_composer: 'WorkflowComposer',
        workflow_optimizer: 'WorkflowOptimizer',
        parameter_manager: 'ParameterManager',
        dependency_manager: 'DependencyManager',
        config: Dict[str, Any]
    ):
        self.template_manager = template_manager
        self.workflow_parser = workflow_parser
        self.workflow_validator = workflow_validator
        self.workflow_composer = workflow_composer
        self.workflow_optimizer = workflow_optimizer
        self.parameter_manager = parameter_manager
        self.dependency_manager = dependency_manager
        self.config = config
        
        # Internal caches
        self.template_cache: Dict[str, WorkflowTemplate] = {}
        self.definition_cache: Dict[UUID, WorkflowDefinition] = {}
        
    async def create_workflow_definition(
        self,
        template_id: str,
        parameters: Dict[str, Any],
        name: Optional[str] = None
    ) -> WorkflowDefinition:
        """Create a workflow definition from a template."""
        try:
            # Load and validate template
            template = await self.template_manager.get_template(template_id)
            await self.workflow_validator.validate_template(template)
            
            # Validate and process parameters
            processed_params = await self.parameter_manager.validate_and_process_parameters(
                template.parameters, parameters
            )
            
            # Create instance ID and name
            instance_id = UUID.uuid4()
            instance_name = name or f"{template.name}-{instance_id.hex[:8]}"
            
            # Compose workflow with parameters
            composed_steps = await self.workflow_composer.compose_workflow(
                template, processed_params
            )
            
            # Create execution plan
            execution_plan = await self.workflow_optimizer.create_execution_plan(
                composed_steps, processed_params
            )
            
            # Create workflow definition
            workflow_definition = WorkflowDefinition(
                template_id=template_id,
                instance_id=instance_id,
                name=instance_name,
                parameters=processed_params,
                steps=composed_steps,
                execution_plan=execution_plan
            )
            
            # Validate complete workflow
            await self.workflow_validator.validate_workflow_definition(workflow_definition)
            
            # Cache and return
            self.definition_cache[instance_id] = workflow_definition
            
            return workflow_definition
            
        except Exception as e:
            raise WorkflowCreationError(f"Failed to create workflow definition: {str(e)}")
    
    async def modify_workflow_definition(
        self,
        instance_id: UUID,
        modifications: Dict[str, Any]
    ) -> WorkflowDefinition:
        """Modify an existing workflow definition."""
        try:
            # Load current definition
            current_definition = await self.get_workflow_definition(instance_id)
            
            # Apply modifications
            modified_definition = await self.workflow_composer.apply_modifications(
                current_definition, modifications
            )
            
            # Re-optimize execution plan
            modified_definition.execution_plan = await self.workflow_optimizer.create_execution_plan(
                modified_definition.steps, modified_definition.parameters
            )
            
            # Validate modified workflow
            await self.workflow_validator.validate_workflow_definition(modified_definition)
            
            # Update cache
            self.definition_cache[instance_id] = modified_definition
            
            return modified_definition
            
        except Exception as e:
            raise WorkflowModificationError(f"Failed to modify workflow: {str(e)}")
    
    async def get_workflow_definition(self, instance_id: UUID) -> WorkflowDefinition:
        """Get workflow definition by instance ID."""
        if instance_id in self.definition_cache:
            return self.definition_cache[instance_id]
        
        # Load from persistent storage if not in cache
        definition = await self._load_workflow_definition_from_storage(instance_id)
        if definition:
            self.definition_cache[instance_id] = definition
            return definition
        
        raise WorkflowNotFoundError(f"Workflow definition not found: {instance_id}")
```

#### 1.2 Template Manager

```python
class TemplateRepository(ABC):
    """Abstract base class for template repositories."""
    
    @abstractmethod
    async def load_template(self, template_id: str) -> Dict[str, Any]:
        pass
    
    @abstractmethod
    async def save_template(self, template_id: str, template_data: Dict[str, Any]) -> None:
        pass
    
    @abstractmethod
    async def list_templates(self, filters: Dict[str, Any] = None) -> List[str]:
        pass
    
    @abstractmethod
    async def delete_template(self, template_id: str) -> None:
        pass

class FileTemplateRepository(TemplateRepository):
    """File-based template repository implementation."""
    
    def __init__(self, base_path: str):
        self.base_path = Path(base_path)
        
    async def load_template(self, template_id: str) -> Dict[str, Any]:
        template_path = self.base_path / f"{template_id}.yaml"
        
        if not template_path.exists():
            raise TemplateNotFoundError(f"Template not found: {template_id}")
        
        with open(template_path, 'r') as f:
            return yaml.safe_load(f)
    
    async def save_template(self, template_id: str, template_data: Dict[str, Any]) -> None:
        template_path = self.base_path / f"{template_id}.yaml"
        template_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(template_path, 'w') as f:
            yaml.dump(template_data, f, default_flow_style=False)

class GitTemplateRepository(TemplateRepository):
    """Git-based template repository implementation."""
    
    def __init__(self, repository_url: str, branch: str = "main"):
        self.repository_url = repository_url
        self.branch = branch
        self.local_path = Path("/tmp/workflow-templates")
        
    async def load_template(self, template_id: str) -> Dict[str, Any]:
        await self._ensure_repository_updated()
        
        template_path = self.local_path / f"{template_id}.yaml"
        if not template_path.exists():
            raise TemplateNotFoundError(f"Template not found: {template_id}")
        
        with open(template_path, 'r') as f:
            return yaml.safe_load(f)
    
    async def _ensure_repository_updated(self) -> None:
        """Ensure local repository is up to date."""
        # Implementation for git pull/clone operations
        pass

class TemplateManager:
    """Manages workflow templates from multiple repositories."""
    
    def __init__(self, repositories: List[TemplateRepository]):
        self.repositories = repositories
        self.template_cache: Dict[str, WorkflowTemplate] = {}
        self.cache_ttl = 3600  # 1 hour
        
    async def get_template(self, template_id: str) -> WorkflowTemplate:
        """Load template from repositories with caching."""
        # Check cache first
        if template_id in self.template_cache:
            template = self.template_cache[template_id]
            if self._is_cache_valid(template):
                return template
        
        # Load from repositories
        for repository in self.repositories:
            try:
                template_data = await repository.load_template(template_id)
                template = await self._parse_template_data(template_data)
                
                # Cache the template
                self.template_cache[template_id] = template
                
                return template
                
            except TemplateNotFoundError:
                continue
        
        raise TemplateNotFoundError(f"Template not found in any repository: {template_id}")
    
    async def _parse_template_data(self, template_data: Dict[str, Any]) -> WorkflowTemplate:
        """Parse raw template data into WorkflowTemplate object."""
        steps = []
        for step_data in template_data.get("steps", []):
            step = WorkflowStep(
                id=step_data["id"],
                name=step_data["name"],
                type=StepType(step_data["type"]),
                agent_type=step_data.get("agent_type"),
                inputs=step_data.get("inputs", {}),
                outputs=step_data.get("outputs", {}),
                parameters=step_data.get("parameters", {}),
                dependencies=step_data.get("dependencies", []),
                conditions=step_data.get("conditions", {}),
                timeout=step_data.get("timeout", 300),
                retry_policy=step_data.get("retry_policy", {}),
                metadata=step_data.get("metadata", {})
            )
            steps.append(step)
        
        return WorkflowTemplate(
            id=template_data["id"],
            name=template_data["name"],
            version=template_data["version"],
            description=template_data.get("description", ""),
            author=template_data.get("author", ""),
            tags=template_data.get("tags", []),
            parameters=template_data.get("parameters", {}),
            steps=steps,
            dependencies=template_data.get("dependencies", []),
            metadata=template_data.get("metadata", {})
        )
```

#### 1.3 Workflow Parser

```python
class WorkflowParser:
    """Parses workflow definitions and templates."""
    
    def __init__(self):
        self.supported_formats = ["yaml", "json"]
        
    async def parse_workflow_file(self, file_path: str) -> WorkflowTemplate:
        """Parse workflow template from file."""
        file_path = Path(file_path)
        
        if not file_path.exists():
            raise WorkflowParseError(f"Workflow file not found: {file_path}")
        
        # Determine format from extension
        if file_path.suffix.lower() == '.yaml' or file_path.suffix.lower() == '.yml':
            return await self._parse_yaml_file(file_path)
        elif file_path.suffix.lower() == '.json':
            return await self._parse_json_file(file_path)
        else:
            raise WorkflowParseError(f"Unsupported file format: {file_path.suffix}")
    
    async def _parse_yaml_file(self, file_path: Path) -> WorkflowTemplate:
        """Parse YAML workflow file."""
        try:
            with open(file_path, 'r') as f:
                data = yaml.safe_load(f)
            
            return await self._parse_workflow_data(data, str(file_path))
            
        except yaml.YAMLError as e:
            raise WorkflowParseError(f"YAML parsing error in {file_path}: {str(e)}")
        except Exception as e:
            raise WorkflowParseError(f"Error parsing workflow file {file_path}: {str(e)}")
    
    async def _parse_json_file(self, file_path: Path) -> WorkflowTemplate:
        """Parse JSON workflow file."""
        try:
            with open(file_path, 'r') as f:
                data = json.load(f)
            
            return await self._parse_workflow_data(data, str(file_path))
            
        except json.JSONDecodeError as e:
            raise WorkflowParseError(f"JSON parsing error in {file_path}: {str(e)}")
        except Exception as e:
            raise WorkflowParseError(f"Error parsing workflow file {file_path}: {str(e)}")
    
    async def _parse_workflow_data(self, data: Dict[str, Any], source: str) -> WorkflowTemplate:
        """Parse workflow data dictionary into WorkflowTemplate."""
        try:
            # Validate required fields
            required_fields = ["id", "name", "version", "steps"]
            for field in required_fields:
                if field not in data:
                    raise WorkflowParseError(f"Missing required field '{field}' in {source}")
            
            # Parse steps
            steps = []
            for i, step_data in enumerate(data["steps"]):
                try:
                    step = await self._parse_step_data(step_data)
                    steps.append(step)
                except Exception as e:
                    raise WorkflowParseError(f"Error parsing step {i} in {source}: {str(e)}")
            
            # Create template
            template = WorkflowTemplate(
                id=data["id"],
                name=data["name"],
                version=data["version"],
                description=data.get("description", ""),
                author=data.get("author", ""),
                tags=data.get("tags", []),
                parameters=data.get("parameters", {}),
                steps=steps,
                dependencies=data.get("dependencies", []),
                metadata=data.get("metadata", {})
            )
            
            return template
            
        except Exception as e:
            raise WorkflowParseError(f"Error parsing workflow data from {source}: {str(e)}")
    
    async def _parse_step_data(self, step_data: Dict[str, Any]) -> WorkflowStep:
        """Parse step data dictionary into WorkflowStep."""
        # Validate required step fields
        required_fields = ["id", "name", "type"]
        for field in required_fields:
            if field not in step_data:
                raise ValueError(f"Missing required step field '{field}'")
        
        # Parse step type
        try:
            step_type = StepType(step_data["type"])
        except ValueError:
            raise ValueError(f"Invalid step type: {step_data['type']}")
        
        return WorkflowStep(
            id=step_data["id"],
            name=step_data["name"],
            type=step_type,
            agent_type=step_data.get("agent_type"),
            inputs=step_data.get("inputs", {}),
            outputs=step_data.get("outputs", {}),
            parameters=step_data.get("parameters", {}),
            dependencies=step_data.get("dependencies", []),
            conditions=step_data.get("conditions", {}),
            timeout=step_data.get("timeout", 300),
            retry_policy=step_data.get("retry_policy", {}),
            metadata=step_data.get("metadata", {})
        )
```

#### 1.4 Workflow Validator

```python
class ValidationResult:
    """Result of workflow validation."""
    
    def __init__(self):
        self.is_valid = True
        self.errors: List[str] = []
        self.warnings: List[str] = []
        
    def add_error(self, message: str) -> None:
        self.errors.append(message)
        self.is_valid = False
        
    def add_warning(self, message: str) -> None:
        self.warnings.append(message)

class WorkflowValidator:
    """Validates workflow templates and definitions."""
    
    def __init__(self, agent_registry: 'AgentRegistry'):
        self.agent_registry = agent_registry
        
    async def validate_template(self, template: WorkflowTemplate) -> ValidationResult:
        """Validate workflow template comprehensively."""
        result = ValidationResult()
        
        # Basic structure validation
        await self._validate_template_structure(template, result)
        
        # Step validation
        await self._validate_steps(template.steps, result)
        
        # Dependency validation
        await self._validate_dependencies(template.steps, result)
        
        # Agent validation
        await self._validate_agents(template.steps, result)
        
        # Parameter validation
        await self._validate_parameters(template.parameters, result)
        
        # Cycle detection
        await self._detect_cycles(template.steps, result)
        
        return result
    
    async def validate_workflow_definition(self, definition: WorkflowDefinition) -> ValidationResult:
        """Validate complete workflow definition."""
        result = ValidationResult()
        
        # Load template for reference
        template = await self._get_template_for_validation(definition.template_id)
        
        # Validate against template
        await self._validate_against_template(definition, template, result)
        
        # Validate execution plan
        await self._validate_execution_plan(definition.execution_plan, result)
        
        # Validate runtime parameters
        await self._validate_runtime_parameters(definition.parameters, template.parameters, result)
        
        return result
    
    async def _validate_template_structure(self, template: WorkflowTemplate, result: ValidationResult) -> None:
        """Validate basic template structure."""
        if not template.id:
            result.add_error("Template ID is required")
        
        if not template.name:
            result.add_error("Template name is required")
        
        if not template.version:
            result.add_error("Template version is required")
        
        # Validate version format (semantic versioning)
        if template.version and not self._is_valid_version(template.version):
            result.add_error(f"Invalid version format: {template.version}")
        
        if not template.steps:
            result.add_error("Template must have at least one step")
    
    async def _validate_steps(self, steps: List[WorkflowStep], result: ValidationResult) -> None:
        """Validate individual workflow steps."""
        step_ids = set()
        
        for step in steps:
            # Check for duplicate step IDs
            if step.id in step_ids:
                result.add_error(f"Duplicate step ID: {step.id}")
            step_ids.add(step.id)
            
            # Validate step structure
            if not step.name:
                result.add_error(f"Step {step.id} must have a name")
            
            # Validate agent type for agent steps
            if step.type == StepType.AGENT and not step.agent_type:
                result.add_error(f"Agent step {step.id} must specify agent_type")
            
            # Validate timeout
            if step.timeout <= 0:
                result.add_error(f"Step {step.id} timeout must be positive")
    
    async def _validate_dependencies(self, steps: List[WorkflowStep], result: ValidationResult) -> None:
        """Validate step dependencies."""
        step_ids = {step.id for step in steps}
        
        for step in steps:
            for dep in step.dependencies:
                if dep not in step_ids:
                    result.add_error(f"Step {step.id} has invalid dependency: {dep}")
    
    async def _validate_agents(self, steps: List[WorkflowStep], result: ValidationResult) -> None:
        """Validate agent availability and compatibility."""
        for step in steps:
            if step.type == StepType.AGENT and step.agent_type:
                try:
                    agent_info = await self.agent_registry.get_agent_info(step.agent_type)
                    
                    # Validate agent capabilities
                    if not agent_info.is_available:
                        result.add_warning(f"Agent {step.agent_type} for step {step.id} is not currently available")
                    
                    # Validate input/output compatibility
                    await self._validate_agent_io_compatibility(step, agent_info, result)
                    
                except AgentNotFoundError:
                    result.add_error(f"Unknown agent type: {step.agent_type} for step {step.id}")
    
    async def _detect_cycles(self, steps: List[WorkflowStep], result: ValidationResult) -> None:
        """Detect circular dependencies using DFS."""
        graph = {step.id: step.dependencies for step in steps}
        visited = set()
        rec_stack = set()
        
        def has_cycle(node):
            if node in rec_stack:
                return True
            
            if node in visited:
                return False
            
            visited.add(node)
            rec_stack.add(node)
            
            for neighbor in graph.get(node, []):
                if has_cycle(neighbor):
                    return True
            
            rec_stack.remove(node)
            return False
        
        for step_id in graph:
            if step_id not in visited:
                if has_cycle(step_id):
                    result.add_error(f"Circular dependency detected involving step: {step_id}")
                    break
```

#### 1.5 Workflow Composer

```python
class WorkflowComposer:
    """Composes and modifies workflows dynamically."""
    
    def __init__(self, parameter_manager: 'ParameterManager'):
        self.parameter_manager = parameter_manager
        
    async def compose_workflow(
        self,
        template: WorkflowTemplate,
        parameters: Dict[str, Any]
    ) -> List[WorkflowStep]:
        """Compose workflow steps from template and parameters."""
        composed_steps = []
        
        for step in template.steps:
            # Apply parameter substitution
            composed_step = await self._apply_parameter_substitution(step, parameters)
            
            # Apply conditional logic
            if await self._should_include_step(composed_step, parameters):
                composed_steps.append(composed_step)
        
        # Apply dynamic step injection
        injected_steps = await self._inject_dynamic_steps(composed_steps, parameters)
        composed_steps.extend(injected_steps)
        
        # Sort by dependencies
        return await self._sort_by_dependencies(composed_steps)
    
    async def apply_modifications(
        self,
        definition: WorkflowDefinition,
        modifications: Dict[str, Any]
    ) -> WorkflowDefinition:
        """Apply runtime modifications to workflow definition."""
        modified_steps = definition.steps.copy()
        
        for modification in modifications.get("step_modifications", []):
            if modification["action"] == "add":
                new_step = await self._create_step_from_modification(modification)
                modified_steps.append(new_step)
            
            elif modification["action"] == "remove":
                modified_steps = [s for s in modified_steps if s.id != modification["step_id"]]
            
            elif modification["action"] == "modify":
                for i, step in enumerate(modified_steps):
                    if step.id == modification["step_id"]:
                        modified_steps[i] = await self._modify_step(step, modification["changes"])
        
        # Create new definition with modified steps
        modified_definition = WorkflowDefinition(
            template_id=definition.template_id,
            instance_id=definition.instance_id,
            name=definition.name,
            parameters=definition.parameters,
            steps=modified_steps,
            execution_plan=None,  # Will be regenerated
            created_at=definition.created_at,
            status=definition.status
        )
        
        return modified_definition
    
    async def _apply_parameter_substitution(
        self,
        step: WorkflowStep,
        parameters: Dict[str, Any]
    ) -> WorkflowStep:
        """Apply parameter substitution to step definition."""
        # Deep copy step to avoid modifying original
        step_dict = step.__dict__.copy()
        
        # Apply parameter substitution to all string fields
        for field_name, field_value in step_dict.items():
            if isinstance(field_value, str):
                step_dict[field_name] = self._substitute_parameters(field_value, parameters)
            elif isinstance(field_value, dict):
                step_dict[field_name] = self._substitute_parameters_in_dict(field_value, parameters)
            elif isinstance(field_value, list):
                step_dict[field_name] = self._substitute_parameters_in_list(field_value, parameters)
        
        return WorkflowStep(**step_dict)
    
    def _substitute_parameters(self, value: str, parameters: Dict[str, Any]) -> str:
        """Substitute parameters in string value using template syntax."""
        # Implementation of parameter substitution using Jinja2 or similar
        # Example: "Hello {{name}}" with parameters {"name": "World"} -> "Hello World"
        import re
        
        def replace_param(match):
            param_name = match.group(1)
            return str(parameters.get(param_name, match.group(0)))
        
        return re.sub(r'\{\{([^}]+)\}\}', replace_param, value)
```

#### 1.6 Workflow Optimizer

```python
@dataclass
class ExecutionPlan:
    """Optimized execution plan for workflow."""
    execution_order: List[List[str]]  # Parallel execution groups
    resource_requirements: Dict[str, Any]
    estimated_duration: float
    critical_path: List[str]
    optimization_metadata: Dict[str, Any]

class WorkflowOptimizer:
    """Optimizes workflow execution plans for performance."""
    
    def __init__(self, agent_registry: 'AgentRegistry'):
        self.agent_registry = agent_registry
        
    async def create_execution_plan(
        self,
        steps: List[WorkflowStep],
        parameters: Dict[str, Any]
    ) -> ExecutionPlan:
        """Create optimized execution plan for workflow steps."""
        # Build dependency graph
        dependency_graph = self._build_dependency_graph(steps)
        
        # Perform topological sort with parallel execution optimization
        execution_order = await self._optimize_execution_order(dependency_graph, steps)
        
        # Calculate resource requirements
        resource_requirements = await self._calculate_resource_requirements(steps)
        
        # Estimate execution duration
        estimated_duration = await self._estimate_execution_duration(steps, execution_order)
        
        # Find critical path
        critical_path = await self._find_critical_path(steps, dependency_graph)
        
        return ExecutionPlan(
            execution_order=execution_order,
            resource_requirements=resource_requirements,
            estimated_duration=estimated_duration,
            critical_path=critical_path,
            optimization_metadata={
                "optimization_timestamp": datetime.utcnow().isoformat(),
                "optimizer_version": "1.0.0"
            }
        )
    
    async def _optimize_execution_order(
        self,
        dependency_graph: Dict[str, List[str]],
        steps: List[WorkflowStep]
    ) -> List[List[str]]:
        """Optimize execution order for maximum parallelism."""
        # Topological sort with parallel execution groups
        in_degree = {step.id: 0 for step in steps}
        
        # Calculate in-degrees
        for step_id, dependencies in dependency_graph.items():
            for dep in dependencies:
                in_degree[step_id] += 1
        
        # Find execution order with parallel groups
        execution_order = []
        remaining_steps = set(step.id for step in steps)
        
        while remaining_steps:
            # Find all steps with no dependencies
            ready_steps = [
                step_id for step_id in remaining_steps 
                if in_degree[step_id] == 0
            ]
            
            if not ready_steps:
                raise WorkflowOptimizationError("Circular dependency detected")
            
            # Add parallel execution group
            execution_order.append(ready_steps)
            
            # Update remaining steps and in-degrees
            for step_id in ready_steps:
                remaining_steps.remove(step_id)
                
                # Update in-degrees for dependent steps
                for other_step_id, deps in dependency_graph.items():
                    if step_id in deps:
                        in_degree[other_step_id] -= 1
        
        return execution_order
    
    async def _calculate_resource_requirements(self, steps: List[WorkflowStep]) -> Dict[str, Any]:
        """Calculate total resource requirements for workflow."""
        total_cpu = 0
        total_memory = 0
        max_concurrent_cpu = 0
        max_concurrent_memory = 0
        
        for step in steps:
            if step.type == StepType.AGENT and step.agent_type:
                agent_info = await self.agent_registry.get_agent_info(step.agent_type)
                
                step_cpu = agent_info.resource_requirements.get("cpu", 1)
                step_memory = agent_info.resource_requirements.get("memory", 512)
                
                total_cpu += step_cpu
                total_memory += step_memory
                
                # For parallel execution estimation
                max_concurrent_cpu = max(max_concurrent_cpu, step_cpu)
                max_concurrent_memory = max(max_concurrent_memory, step_memory)
        
        return {
            "total_cpu": total_cpu,
            "total_memory": total_memory,
            "max_concurrent_cpu": max_concurrent_cpu,
            "max_concurrent_memory": max_concurrent_memory,
            "estimated_agents": len([s for s in steps if s.type == StepType.AGENT])
        }
```

### 2. Database Schema

```sql
-- Workflow Templates Table
CREATE TABLE workflow_templates (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    version VARCHAR(20) NOT NULL,
    description TEXT,
    author VARCHAR(100),
    tags JSONB DEFAULT '[]',
    parameters JSONB NOT NULL DEFAULT '{}',
    template_data JSONB NOT NULL,
    dependencies JSONB DEFAULT '[]',
    metadata JSONB DEFAULT '{}',
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    UNIQUE(name, version)
);

-- Workflow Definitions Table
CREATE TABLE workflow_definitions (
    instance_id UUID PRIMARY KEY,
    template_id VARCHAR(100) REFERENCES workflow_templates(id),
    name VARCHAR(200) NOT NULL,
    parameters JSONB NOT NULL DEFAULT '{}',
    definition_data JSONB NOT NULL,
    execution_plan JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Template Dependencies Table
CREATE TABLE template_dependencies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id VARCHAR(100) REFERENCES workflow_templates(id),
    dependency_id VARCHAR(100) REFERENCES workflow_templates(id),
    dependency_type VARCHAR(50) NOT NULL,
    version_constraint VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Template Usage Analytics
CREATE TABLE template_usage_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id VARCHAR(100) REFERENCES workflow_templates(id),
    usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
    usage_count INTEGER NOT NULL DEFAULT 1,
    total_execution_time INTERVAL,
    success_rate NUMERIC(5,4),
    average_duration INTERVAL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    UNIQUE(template_id, usage_date)
);

-- Workflow Modifications Log
CREATE TABLE workflow_modifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    instance_id UUID REFERENCES workflow_definitions(instance_id),
    modification_type VARCHAR(50) NOT NULL,
    modification_data JSONB NOT NULL,
    applied_by VARCHAR(100) NOT NULL,
    applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    rollback_data JSONB
);

-- Indexes for performance
CREATE INDEX idx_workflow_templates_name ON workflow_templates(name);
CREATE INDEX idx_workflow_templates_status ON workflow_templates(status);
CREATE INDEX idx_workflow_templates_created_at ON workflow_templates(created_at);
CREATE INDEX idx_workflow_definitions_template_id ON workflow_definitions(template_id);
CREATE INDEX idx_workflow_definitions_status ON workflow_definitions(status);
CREATE INDEX idx_template_dependencies_template_id ON template_dependencies(template_id);
CREATE INDEX idx_template_usage_analytics_template_id ON template_usage_analytics(template_id);
CREATE INDEX idx_workflow_modifications_instance_id ON workflow_modifications(instance_id);

-- Full-text search indexes
CREATE INDEX idx_workflow_templates_search ON workflow_templates USING GIN(to_tsvector('english', name || ' ' || COALESCE(description, '')));
```

### 3. Configuration Schema

```yaml
# workflow_manager_config.yaml
workflow_manager:
  name: "workflow-manager"
  version: "1.0.0"
  
template_repositories:
  - type: "file"
    name: "local-templates"
    config:
      base_path: "/app/templates"
      watch_for_changes: true
  
  - type: "git"
    name: "shared-templates"
    config:
      repository_url: "https://github.com/company/workflow-templates.git"
      branch: "main"
      sync_interval: 300
      credentials:
        type: "ssh_key"
        key_file: "/app/keys/git_key"

cache:
  template_cache_ttl: 3600
  definition_cache_ttl: 1800
  max_cache_size: 1000

validation:
  strict_mode: true
  allow_unknown_agents: false
  max_workflow_steps: 1000
  max_execution_time: 86400

optimization:
  enable_parallel_optimization: true
  max_parallel_steps: 10
  resource_optimization: true
  critical_path_analysis: true

database:
  host: "postgres.example.com"
  port: 5432
  database: "workflow_manager_db"
  username: "${DB_USERNAME}"
  password: "${DB_PASSWORD}"
  pool_size: 20

monitoring:
  metrics_enabled: true
  performance_tracking: true
  usage_analytics: true

security:
  template_signature_verification: true
  parameter_encryption: true
  access_logging: true
```

### 4. API Design

#### 4.1 REST API Implementation

```python
from fastapi import FastAPI, HTTPException, Depends, Query, Body
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from uuid import UUID

app = FastAPI(title="Workflow Manager API", version="1.0.0")

class TemplateCreateRequest(BaseModel):
    name: str
    version: str
    description: Optional[str] = None
    author: Optional[str] = None
    tags: List[str] = []
    template_data: Dict[str, Any]

class WorkflowCreateRequest(BaseModel):
    template_id: str
    name: Optional[str] = None
    parameters: Dict[str, Any] = {}

class WorkflowModificationRequest(BaseModel):
    modifications: Dict[str, Any]

@app.post("/templates", response_model=Dict[str, Any])
async def create_template(
    request: TemplateCreateRequest,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Create a new workflow template."""
    try:
        template = await workflow_manager.template_manager.create_template(
            name=request.name,
            version=request.version,
            description=request.description,
            author=request.author,
            tags=request.tags,
            template_data=request.template_data
        )
        
        return {
            "id": template.id,
            "name": template.name,
            "version": template.version,
            "status": template.status.value,
            "created_at": template.created_at.isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/templates/{template_id}")
async def get_template(
    template_id: str,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Get workflow template by ID."""
    try:
        template = await workflow_manager.template_manager.get_template(template_id)
        
        return {
            "id": template.id,
            "name": template.name,
            "version": template.version,
            "description": template.description,
            "author": template.author,
            "tags": template.tags,
            "parameters": template.parameters,
            "steps": [step.__dict__ for step in template.steps],
            "status": template.status.value,
            "created_at": template.created_at.isoformat(),
            "updated_at": template.updated_at.isoformat()
        }
        
    except TemplateNotFoundError:
        raise HTTPException(status_code=404, detail="Template not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/templates/{template_id}/validate")
async def validate_template(
    template_id: str,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Validate workflow template."""
    try:
        template = await workflow_manager.template_manager.get_template(template_id)
        result = await workflow_manager.workflow_validator.validate_template(template)
        
        return {
            "is_valid": result.is_valid,
            "errors": result.errors,
            "warnings": result.warnings
        }
        
    except TemplateNotFoundError:
        raise HTTPException(status_code=404, detail="Template not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/workflows", response_model=Dict[str, Any])
async def create_workflow(
    request: WorkflowCreateRequest,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Create workflow definition from template."""
    try:
        definition = await workflow_manager.create_workflow_definition(
            template_id=request.template_id,
            parameters=request.parameters,
            name=request.name
        )
        
        return {
            "instance_id": str(definition.instance_id),
            "template_id": definition.template_id,
            "name": definition.name,
            "status": definition.status.value,
            "created_at": definition.created_at.isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/workflows/{instance_id}")
async def get_workflow(
    instance_id: UUID,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Get workflow definition by instance ID."""
    try:
        definition = await workflow_manager.get_workflow_definition(instance_id)
        
        return {
            "instance_id": str(definition.instance_id),
            "template_id": definition.template_id,
            "name": definition.name,
            "parameters": definition.parameters,
            "steps": [step.__dict__ for step in definition.steps],
            "execution_plan": definition.execution_plan.__dict__,
            "status": definition.status.value,
            "created_at": definition.created_at.isoformat()
        }
        
    except WorkflowNotFoundError:
        raise HTTPException(status_code=404, detail="Workflow not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/workflows/{instance_id}")
async def modify_workflow(
    instance_id: UUID,
    request: WorkflowModificationRequest,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Modify existing workflow definition."""
    try:
        modified_definition = await workflow_manager.modify_workflow_definition(
            instance_id=instance_id,
            modifications=request.modifications
        )
        
        return {
            "instance_id": str(modified_definition.instance_id),
            "status": modified_definition.status.value,
            "updated_at": datetime.utcnow().isoformat()
        }
        
    except WorkflowNotFoundError:
        raise HTTPException(status_code=404, detail="Workflow not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/workflows/{instance_id}/validate")
async def validate_workflow(
    instance_id: UUID,
    workflow_manager: WorkflowManager = Depends(get_workflow_manager)
):
    """Validate workflow definition."""
    try:
        definition = await workflow_manager.get_workflow_definition(instance_id)
        result = await workflow_manager.workflow_validator.validate_workflow_definition(definition)
        
        return {
            "is_valid": result.is_valid,
            "errors": result.errors,
            "warnings": result.warnings
        }
        
    except WorkflowNotFoundError:
        raise HTTPException(status_code=404, detail="Workflow not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

## Error Handling and Recovery

### Custom Exceptions

```python
class WorkflowManagerError(Exception):
    """Base exception for workflow manager errors."""
    pass

class TemplateNotFoundError(WorkflowManagerError):
    """Raised when template is not found."""
    pass

class WorkflowCreationError(WorkflowManagerError):
    """Raised when workflow creation fails."""
    pass

class WorkflowValidationError(WorkflowManagerError):
    """Raised when workflow validation fails."""
    pass

class WorkflowParseError(WorkflowManagerError):
    """Raised when workflow parsing fails."""
    pass

class WorkflowOptimizationError(WorkflowManagerError):
    """Raised when workflow optimization fails."""
    pass
```

## Performance Optimization

### Caching Strategy

```python
class CacheManager:
    """Manages caching for workflow manager components."""
    
    def __init__(self, redis_client: 'RedisClient'):
        self.redis = redis_client
        self.local_cache: Dict[str, Any] = {}
        self.cache_ttl = {
            "template": 3600,    # 1 hour
            "definition": 1800,  # 30 minutes
            "validation": 300    # 5 minutes
        }
    
    async def get_template(self, template_id: str) -> Optional[WorkflowTemplate]:
        """Get template from cache."""
        # Check local cache first
        if template_id in self.local_cache:
            return self.local_cache[template_id]
        
        # Check Redis cache
        cached_data = await self.redis.get(f"template:{template_id}")
        if cached_data:
            template = self._deserialize_template(cached_data)
            self.local_cache[template_id] = template
            return template
        
        return None
    
    async def set_template(self, template: WorkflowTemplate) -> None:
        """Store template in cache."""
        serialized_data = self._serialize_template(template)
        
        # Store in Redis
        await self.redis.setex(
            f"template:{template.id}",
            self.cache_ttl["template"],
            serialized_data
        )
        
        # Store in local cache
        self.local_cache[template.id] = template
```

## Security Implementation

### Template Security

```python
class TemplateSecurityManager:
    """Manages security for workflow templates."""
    
    def __init__(self, encryption_key: str):
        self.encryption_key = encryption_key
        
    async def encrypt_sensitive_parameters(
        self, 
        parameters: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Encrypt sensitive parameters in template."""
        encrypted_params = {}
        
        for key, value in parameters.items():
            if self._is_sensitive_parameter(key):
                encrypted_params[key] = self._encrypt_value(str(value))
            else:
                encrypted_params[key] = value
        
        return encrypted_params
    
    async def validate_template_signature(
        self, 
        template_data: Dict[str, Any],
        signature: str
    ) -> bool:
        """Validate template digital signature."""
        # Implementation of digital signature validation
        pass
    
    def _is_sensitive_parameter(self, param_name: str) -> bool:
        """Check if parameter contains sensitive data."""
        sensitive_patterns = [
            "password", "secret", "key", "token", 
            "credential", "auth", "api_key"
        ]
        
        param_lower = param_name.lower()
        return any(pattern in param_lower for pattern in sensitive_patterns)
```

## Monitoring and Metrics

### Performance Metrics

```python
from prometheus_client import Counter, Histogram, Gauge
import time

# Metrics definitions
template_operations = Counter('template_operations_total', 'Template operations', ['operation', 'status'])
workflow_creation_time = Histogram('workflow_creation_duration_seconds', 'Workflow creation time')
template_cache_hits = Counter('template_cache_hits_total', 'Template cache hits')
template_cache_misses = Counter('template_cache_misses_total', 'Template cache misses')
active_workflows = Gauge('active_workflows_total', 'Number of active workflow definitions')

class MetricsCollector:
    """Collects performance and usage metrics."""
    
    def record_template_operation(self, operation: str, status: str) -> None:
        """Record template operation metrics."""
        template_operations.labels(operation=operation, status=status).inc()
    
    def record_workflow_creation(self, duration: float) -> None:
        """Record workflow creation duration."""
        workflow_creation_time.observe(duration)
    
    def record_cache_hit(self) -> None:
        """Record template cache hit."""
        template_cache_hits.inc()
    
    def record_cache_miss(self) -> None:
        """Record template cache miss."""
        template_cache_misses.inc()
```

## Testing Strategy

### Unit Tests

```python
import pytest
from unittest.mock import AsyncMock, MagicMock
from workflow_manager import WorkflowManager, TemplateManager

@pytest.fixture
def sample_template():
    """Create sample workflow template for testing."""
    return WorkflowTemplate(
        id="test-template",
        name="Test Template",
        version="1.0.0",
        description="Test template for unit tests",
        author="Test Author",
        tags=["test"],
        parameters={
            "param1": {"type": "string", "required": True},
            "param2": {"type": "integer", "default": 10}
        },
        steps=[
            WorkflowStep(
                id="step1",
                name="First Step",
                type=StepType.AGENT,
                agent_type="test-agent",
                inputs={"input1": "{{param1}}"},
                dependencies=[]
            )
        ]
    )

@pytest.mark.asyncio
async def test_create_workflow_definition(sample_template):
    """Test workflow definition creation."""
    # Setup mocks
    template_manager = AsyncMock()
    template_manager.get_template.return_value = sample_template
    
    workflow_validator = AsyncMock()
    validation_result = ValidationResult()
    workflow_validator.validate_template.return_value = validation_result
    workflow_validator.validate_workflow_definition.return_value = validation_result
    
    # Create workflow manager
    workflow_manager = WorkflowManager(
        template_manager=template_manager,
        workflow_parser=AsyncMock(),
        workflow_validator=workflow_validator,
        workflow_composer=AsyncMock(),
        workflow_optimizer=AsyncMock(),
        parameter_manager=AsyncMock(),
        dependency_manager=AsyncMock(),
        config={}
    )
    
    # Test workflow creation
    definition = await workflow_manager.create_workflow_definition(
        template_id="test-template",
        parameters={"param1": "test-value"}
    )
    
    assert definition.template_id == "test-template"
    assert definition.parameters["param1"] == "test-value"
    assert len(definition.steps) == 1
```

## Deployment Configuration

### Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: workflow-manager
  labels:
    app: workflow-manager
spec:
  replicas: 3
  selector:
    matchLabels:
      app: workflow-manager
  template:
    metadata:
      labels:
        app: workflow-manager
    spec:
      containers:
      - name: workflow-manager
        image: workflow-manager:latest
        ports:
        - containerPort: 8000
          name: http
        - containerPort: 9090
          name: metrics
        env:
        - name: DB_USERNAME
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: username
        - name: DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: password
        volumeMounts:
        - name: template-storage
          mountPath: /app/templates
        - name: config-volume
          mountPath: /app/config
        resources:
          requests:
            memory: "1Gi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "1000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 10
      volumes:
      - name: template-storage
        persistentVolumeClaim:
          claimName: template-storage-pvc
      - name: config-volume
        configMap:
          name: workflow-manager-config
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: template-storage-pvc
spec:
  accessModes:
    - ReadWriteMany
  resources:
    requests:
      storage: 10Gi
  storageClassName: standard
```