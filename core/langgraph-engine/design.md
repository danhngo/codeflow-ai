# LangGraph Engine Design

## Overview

The LangGraph Engine is the core orchestration component of the multi-agent software development workflow system. It manages workflow execution, state persistence, agent coordination, and provides a robust foundation for complex multi-step processes.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "LangGraph Engine Core"
        WM[Workflow Manager]
        SM[State Manager]
        AO[Agent Orchestrator]
        EM[Event Manager]
        CM[Configuration Manager]
    end
    
    subgraph "External Systems"
        DB[(PostgreSQL)]
        Cache[(Redis)]
        Queue[Pub/Sub]
        Agents[Agent Pool]
    end
    
    subgraph "APIs"
        REST[REST API]
        GQL[GraphQL API]
        WS[WebSocket API]
    end
    
    WM --> SM
    WM --> AO
    WM --> EM
    AO --> Agents
    SM --> DB
    SM --> Cache
    EM --> Queue
    CM --> WM
    
    REST --> WM
    GQL --> WM
    WS --> EM
```

## Core Components

### 1. LangGraph Engine Core

#### 1.1 LangGraphEngine Class

```python
from typing import Dict, Any, Optional, List
from uuid import UUID
from enum import Enum
import asyncio
from dataclasses import dataclass
from abc import ABC, abstractmethod

class WorkflowStatus(Enum):
    PENDING = "pending"
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"

@dataclass
class WorkflowConfig:
    """Workflow configuration and parameters."""
    id: UUID
    name: str
    template_id: str
    parameters: Dict[str, Any]
    timeout: int = 3600
    retry_policy: Dict[str, Any] = None
    checkpoint_interval: int = 300

@dataclass
class WorkflowState:
    """Complete workflow execution state."""
    workflow_id: UUID
    status: WorkflowStatus
    current_step: str
    step_history: List[str]
    variables: Dict[str, Any]
    checkpoint_data: Dict[str, Any]
    error_info: Optional[Dict[str, Any]] = None
    created_at: str
    updated_at: str

class LangGraphEngine:
    """Main orchestration engine for LangGraph workflows."""
    
    def __init__(
        self,
        config: Dict[str, Any],
        state_manager: 'StateManager',
        agent_orchestrator: 'AgentOrchestrator',
        event_manager: 'EventManager'
    ):
        self.config = config
        self.state_manager = state_manager
        self.agent_orchestrator = agent_orchestrator
        self.event_manager = event_manager
        self.workflow_manager = WorkflowManager(self)
        self.running_workflows: Dict[UUID, asyncio.Task] = {}
        
    async def start_workflow(
        self, 
        workflow_config: WorkflowConfig
    ) -> UUID:
        """Start a new workflow execution."""
        try:
            # Validate workflow configuration
            await self._validate_workflow_config(workflow_config)
            
            # Initialize workflow state
            state = WorkflowState(
                workflow_id=workflow_config.id,
                status=WorkflowStatus.PENDING,
                current_step="initialize",
                step_history=[],
                variables=workflow_config.parameters,
                checkpoint_data={},
                created_at=datetime.utcnow().isoformat(),
                updated_at=datetime.utcnow().isoformat()
            )
            
            # Persist initial state
            await self.state_manager.save_workflow_state(state)
            
            # Start workflow execution task
            task = asyncio.create_task(
                self._execute_workflow(workflow_config, state)
            )
            self.running_workflows[workflow_config.id] = task
            
            # Emit workflow started event
            await self.event_manager.emit_event(
                "workflow.started",
                {"workflow_id": workflow_config.id}
            )
            
            return workflow_config.id
            
        except Exception as e:
            await self.event_manager.emit_event(
                "workflow.start_failed",
                {"workflow_id": workflow_config.id, "error": str(e)}
            )
            raise
    
    async def _execute_workflow(
        self,
        config: WorkflowConfig,
        state: WorkflowState
    ) -> None:
        """Execute workflow steps according to the workflow definition."""
        try:
            # Load workflow template
            template = await self.workflow_manager.load_template(config.template_id)
            
            # Update state to running
            state.status = WorkflowStatus.RUNNING
            await self.state_manager.save_workflow_state(state)
            
            # Execute workflow steps
            for step in template.steps:
                try:
                    # Check for cancellation
                    if state.status == WorkflowStatus.CANCELLED:
                        break
                    
                    # Execute step
                    result = await self._execute_step(step, state, config)
                    
                    # Update state with step result
                    state.current_step = step.id
                    state.step_history.append(step.id)
                    state.variables.update(result.variables)
                    state.updated_at = datetime.utcnow().isoformat()
                    
                    # Create checkpoint if needed
                    if self._should_checkpoint(step, config):
                        await self._create_checkpoint(state)
                    
                    # Emit step completed event
                    await self.event_manager.emit_event(
                        "workflow.step_completed",
                        {
                            "workflow_id": config.id,
                            "step_id": step.id,
                            "duration": result.duration
                        }
                    )
                    
                except Exception as step_error:
                    await self._handle_step_error(step, step_error, state, config)
            
            # Mark workflow as completed
            state.status = WorkflowStatus.COMPLETED
            state.updated_at = datetime.utcnow().isoformat()
            await self.state_manager.save_workflow_state(state)
            
            # Emit workflow completed event
            await self.event_manager.emit_event(
                "workflow.completed",
                {"workflow_id": config.id}
            )
            
        except Exception as e:
            # Mark workflow as failed
            state.status = WorkflowStatus.FAILED
            state.error_info = {
                "error": str(e),
                "timestamp": datetime.utcnow().isoformat()
            }
            await self.state_manager.save_workflow_state(state)
            
            # Emit workflow failed event
            await self.event_manager.emit_event(
                "workflow.failed",
                {"workflow_id": config.id, "error": str(e)}
            )
            
        finally:
            # Cleanup running workflow reference
            if config.id in self.running_workflows:
                del self.running_workflows[config.id]
```

#### 1.2 Workflow Manager

```python
class WorkflowTemplate:
    """Workflow template definition."""
    
    def __init__(self, template_data: Dict[str, Any]):
        self.id = template_data["id"]
        self.name = template_data["name"]
        self.version = template_data["version"]
        self.steps = [WorkflowStep(step) for step in template_data["steps"]]
        self.conditions = template_data.get("conditions", {})
        self.parameters = template_data.get("parameters", {})

class WorkflowStep:
    """Individual workflow step definition."""
    
    def __init__(self, step_data: Dict[str, Any]):
        self.id = step_data["id"]
        self.type = step_data["type"]
        self.agent_type = step_data.get("agent_type")
        self.inputs = step_data.get("inputs", {})
        self.outputs = step_data.get("outputs", {})
        self.conditions = step_data.get("conditions", {})
        self.timeout = step_data.get("timeout", 300)
        self.retry_policy = step_data.get("retry_policy", {})

class WorkflowManager:
    """Manages workflow templates and execution logic."""
    
    def __init__(self, engine: LangGraphEngine):
        self.engine = engine
        self.templates: Dict[str, WorkflowTemplate] = {}
        
    async def load_template(self, template_id: str) -> WorkflowTemplate:
        """Load workflow template from storage."""
        if template_id in self.templates:
            return self.templates[template_id]
            
        # Load from external storage
        template_data = await self._fetch_template_data(template_id)
        template = WorkflowTemplate(template_data)
        self.templates[template_id] = template
        
        return template
    
    async def validate_template(self, template: WorkflowTemplate) -> bool:
        """Validate workflow template structure and dependencies."""
        try:
            # Validate step dependencies
            step_ids = {step.id for step in template.steps}
            for step in template.steps:
                for input_dep in step.inputs.get("dependencies", []):
                    if input_dep not in step_ids:
                        raise ValueError(f"Missing dependency: {input_dep}")
            
            # Validate agent types
            for step in template.steps:
                if step.agent_type:
                    await self.engine.agent_orchestrator.validate_agent_type(
                        step.agent_type
                    )
            
            return True
            
        except Exception as e:
            logger.error(f"Template validation failed: {e}")
            return False
```

#### 1.3 State Manager

```python
class StateManager:
    """Manages workflow state persistence and retrieval."""
    
    def __init__(
        self,
        db_connection: 'DatabaseConnection',
        cache_connection: 'CacheConnection'
    ):
        self.db = db_connection
        self.cache = cache_connection
        
    async def save_workflow_state(self, state: WorkflowState) -> None:
        """Persist workflow state to storage."""
        try:
            # Save to database for durability
            await self.db.execute("""
                INSERT INTO workflow_states (
                    workflow_id, status, current_step, step_history,
                    variables, checkpoint_data, error_info,
                    created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                ON CONFLICT (workflow_id) 
                DO UPDATE SET
                    status = EXCLUDED.status,
                    current_step = EXCLUDED.current_step,
                    step_history = EXCLUDED.step_history,
                    variables = EXCLUDED.variables,
                    checkpoint_data = EXCLUDED.checkpoint_data,
                    error_info = EXCLUDED.error_info,
                    updated_at = EXCLUDED.updated_at
            """, [
                str(state.workflow_id),
                state.status.value,
                state.current_step,
                json.dumps(state.step_history),
                json.dumps(state.variables),
                json.dumps(state.checkpoint_data),
                json.dumps(state.error_info),
                state.created_at,
                state.updated_at
            ])
            
            # Cache for quick access
            await self.cache.set(
                f"workflow_state:{state.workflow_id}",
                json.dumps(state.__dict__, default=str),
                ex=3600  # 1 hour TTL
            )
            
        except Exception as e:
            logger.error(f"Failed to save workflow state: {e}")
            raise
    
    async def load_workflow_state(self, workflow_id: UUID) -> Optional[WorkflowState]:
        """Load workflow state from storage."""
        try:
            # Try cache first
            cached_state = await self.cache.get(f"workflow_state:{workflow_id}")
            if cached_state:
                state_data = json.loads(cached_state)
                return WorkflowState(**state_data)
            
            # Load from database
            row = await self.db.fetchrow("""
                SELECT * FROM workflow_states 
                WHERE workflow_id = $1
            """, str(workflow_id))
            
            if row:
                state = WorkflowState(
                    workflow_id=UUID(row['workflow_id']),
                    status=WorkflowStatus(row['status']),
                    current_step=row['current_step'],
                    step_history=json.loads(row['step_history']),
                    variables=json.loads(row['variables']),
                    checkpoint_data=json.loads(row['checkpoint_data']),
                    error_info=json.loads(row['error_info']) if row['error_info'] else None,
                    created_at=row['created_at'],
                    updated_at=row['updated_at']
                )
                
                # Update cache
                await self.cache.set(
                    f"workflow_state:{workflow_id}",
                    json.dumps(state.__dict__, default=str),
                    ex=3600
                )
                
                return state
            
            return None
            
        except Exception as e:
            logger.error(f"Failed to load workflow state: {e}")
            raise
```

#### 1.4 Agent Orchestrator

```python
class AgentOrchestrator:
    """Orchestrates agent execution and coordination."""
    
    def __init__(self, agent_registry: 'AgentRegistry'):
        self.agent_registry = agent_registry
        self.active_agents: Dict[str, 'BaseAgent'] = {}
        
    async def execute_agent_step(
        self,
        step: WorkflowStep,
        context: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Execute a workflow step using the appropriate agent."""
        try:
            # Get agent instance
            agent = await self._get_agent(step.agent_type)
            
            # Prepare agent context
            agent_context = {
                "step_id": step.id,
                "inputs": step.inputs,
                "variables": context.get("variables", {}),
                "timeout": step.timeout
            }
            
            # Execute agent
            start_time = time.time()
            result = await agent.execute(agent_context)
            duration = time.time() - start_time
            
            # Validate result
            await self._validate_agent_result(result, step.outputs)
            
            return {
                "success": True,
                "result": result,
                "duration": duration,
                "variables": result.get("variables", {})
            }
            
        except Exception as e:
            logger.error(f"Agent execution failed: {e}")
            return {
                "success": False,
                "error": str(e),
                "duration": 0,
                "variables": {}
            }
    
    async def _get_agent(self, agent_type: str) -> 'BaseAgent':
        """Get or create agent instance."""
        if agent_type in self.active_agents:
            return self.active_agents[agent_type]
        
        # Create new agent instance
        agent = await self.agent_registry.create_agent(agent_type)
        self.active_agents[agent_type] = agent
        
        return agent
```

### 2. Database Schema

```sql
-- Workflow States Table
CREATE TABLE workflow_states (
    workflow_id UUID PRIMARY KEY,
    status VARCHAR(20) NOT NULL,
    current_step VARCHAR(100) NOT NULL,
    step_history JSONB NOT NULL DEFAULT '[]',
    variables JSONB NOT NULL DEFAULT '{}',
    checkpoint_data JSONB NOT NULL DEFAULT '{}',
    error_info JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Workflow Templates Table
CREATE TABLE workflow_templates (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    version VARCHAR(20) NOT NULL,
    template_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true
);

-- Workflow Executions Table
CREATE TABLE workflow_executions (
    id UUID PRIMARY KEY,
    workflow_id UUID REFERENCES workflow_states(workflow_id),
    template_id VARCHAR(100) REFERENCES workflow_templates(id),
    started_by VARCHAR(100) NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_seconds INTEGER,
    final_status VARCHAR(20),
    execution_metadata JSONB
);

-- Workflow Checkpoints Table
CREATE TABLE workflow_checkpoints (
    id UUID PRIMARY KEY,
    workflow_id UUID REFERENCES workflow_states(workflow_id),
    checkpoint_name VARCHAR(100) NOT NULL,
    checkpoint_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Agent Executions Table
CREATE TABLE agent_executions (
    id UUID PRIMARY KEY,
    workflow_id UUID REFERENCES workflow_states(workflow_id),
    step_id VARCHAR(100) NOT NULL,
    agent_type VARCHAR(50) NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_seconds NUMERIC(10,3),
    success BOOLEAN,
    input_data JSONB,
    output_data JSONB,
    error_info JSONB
);

-- Indexes
CREATE INDEX idx_workflow_states_status ON workflow_states(status);
CREATE INDEX idx_workflow_states_updated_at ON workflow_states(updated_at);
CREATE INDEX idx_workflow_executions_started_at ON workflow_executions(started_at);
CREATE INDEX idx_agent_executions_workflow_id ON agent_executions(workflow_id);
CREATE INDEX idx_agent_executions_agent_type ON agent_executions(agent_type);
```

### 3. Configuration Schema

```yaml
# langgraph_engine_config.yaml
engine:
  name: "langgraph-engine"
  version: "1.0.0"
  environment: "production"
  
execution:
  max_concurrent_workflows: 100
  default_timeout: 3600
  checkpoint_interval: 300
  retry_attempts: 3
  retry_backoff: 2.0

database:
  host: "postgres.example.com"
  port: 5432
  database: "workflow_db"
  username: "${DB_USERNAME}"
  password: "${DB_PASSWORD}"
  pool_size: 20
  timeout: 30

cache:
  host: "redis.example.com"
  port: 6379
  database: 0
  password: "${REDIS_PASSWORD}"
  pool_size: 10
  timeout: 5

messaging:
  type: "pubsub"
  project_id: "my-project"
  topic_prefix: "workflow"
  subscription_prefix: "engine"

monitoring:
  metrics_enabled: true
  tracing_enabled: true
  log_level: "INFO"
  prometheus_port: 9090

security:
  tls_enabled: true
  cert_file: "/etc/ssl/certs/engine.crt"
  key_file: "/etc/ssl/private/engine.key"
  encryption_key: "${ENCRYPTION_KEY}"

agents:
  registry_type: "kubernetes"
  discovery_interval: 30
  health_check_interval: 10
  timeout: 300
```

### 4. API Design

#### 4.1 REST API Endpoints

```python
from fastapi import FastAPI, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional
import uuid

app = FastAPI(title="LangGraph Engine API", version="1.0.0")

class WorkflowCreateRequest(BaseModel):
    template_id: str
    name: str
    parameters: Dict[str, Any] = {}
    timeout: int = 3600

class WorkflowResponse(BaseModel):
    id: UUID
    name: str
    status: str
    current_step: str
    created_at: str
    updated_at: str

@app.post("/workflows", response_model=WorkflowResponse)
async def create_workflow(
    request: WorkflowCreateRequest,
    engine: LangGraphEngine = Depends(get_engine)
):
    """Create and start a new workflow."""
    try:
        workflow_config = WorkflowConfig(
            id=uuid.uuid4(),
            name=request.name,
            template_id=request.template_id,
            parameters=request.parameters,
            timeout=request.timeout
        )
        
        workflow_id = await engine.start_workflow(workflow_config)
        state = await engine.state_manager.load_workflow_state(workflow_id)
        
        return WorkflowResponse(
            id=state.workflow_id,
            name=workflow_config.name,
            status=state.status.value,
            current_step=state.current_step,
            created_at=state.created_at,
            updated_at=state.updated_at
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/workflows/{workflow_id}", response_model=WorkflowResponse)
async def get_workflow(
    workflow_id: UUID,
    engine: LangGraphEngine = Depends(get_engine)
):
    """Get workflow status and details."""
    state = await engine.state_manager.load_workflow_state(workflow_id)
    
    if not state:
        raise HTTPException(status_code=404, detail="Workflow not found")
    
    return WorkflowResponse(
        id=state.workflow_id,
        name="", # Load from config
        status=state.status.value,
        current_step=state.current_step,
        created_at=state.created_at,
        updated_at=state.updated_at
    )

@app.post("/workflows/{workflow_id}/pause")
async def pause_workflow(
    workflow_id: UUID,
    engine: LangGraphEngine = Depends(get_engine)
):
    """Pause workflow execution."""
    await engine.pause_workflow(workflow_id)
    return {"message": "Workflow paused"}

@app.post("/workflows/{workflow_id}/resume")
async def resume_workflow(
    workflow_id: UUID,
    engine: LangGraphEngine = Depends(get_engine)
):
    """Resume paused workflow."""
    await engine.resume_workflow(workflow_id)
    return {"message": "Workflow resumed"}

@app.delete("/workflows/{workflow_id}")
async def cancel_workflow(
    workflow_id: UUID,
    engine: LangGraphEngine = Depends(get_engine)
):
    """Cancel workflow execution."""
    await engine.cancel_workflow(workflow_id)
    return {"message": "Workflow cancelled"}
```

#### 4.2 WebSocket API for Real-time Updates

```python
from fastapi import WebSocket, WebSocketDisconnect
import json

@app.websocket("/workflows/{workflow_id}/events")
async def workflow_events(
    websocket: WebSocket,
    workflow_id: UUID,
    engine: LangGraphEngine = Depends(get_engine)
):
    """Stream real-time workflow events."""
    await websocket.accept()
    
    try:
        # Subscribe to workflow events
        event_subscription = await engine.event_manager.subscribe(
            f"workflow.{workflow_id}.*"
        )
        
        async for event in event_subscription:
            await websocket.send_text(json.dumps({
                "type": event.type,
                "data": event.data,
                "timestamp": event.timestamp
            }))
            
    except WebSocketDisconnect:
        # Clean up subscription
        await event_subscription.unsubscribe()
```

## Error Handling and Recovery

### Error Classification

```python
class WorkflowError(Exception):
    """Base workflow error class."""
    pass

class ConfigurationError(WorkflowError):
    """Workflow configuration errors."""
    pass

class ExecutionError(WorkflowError):
    """Runtime execution errors."""
    pass

class AgentError(WorkflowError):
    """Agent-related errors."""
    pass

class StateError(WorkflowError):
    """State management errors."""
    pass

class TimeoutError(WorkflowError):
    """Timeout-related errors."""
    pass
```

### Recovery Mechanisms

```python
class RecoveryManager:
    """Manages workflow recovery and retry logic."""
    
    async def handle_step_failure(
        self,
        step: WorkflowStep,
        error: Exception,
        state: WorkflowState,
        config: WorkflowConfig
    ) -> bool:
        """Handle step execution failure with retry logic."""
        retry_count = state.variables.get(f"{step.id}_retry_count", 0)
        max_retries = step.retry_policy.get("max_retries", 3)
        
        if retry_count < max_retries:
            # Calculate backoff delay
            backoff = step.retry_policy.get("backoff", 1.0)
            delay = backoff * (2 ** retry_count)
            
            # Update retry count
            state.variables[f"{step.id}_retry_count"] = retry_count + 1
            
            # Wait before retry
            await asyncio.sleep(delay)
            
            return True  # Retry the step
        
        return False  # No more retries
```

## Performance Optimization

### Resource Management

```python
class ResourceManager:
    """Manages engine resource allocation and optimization."""
    
    def __init__(self):
        self.workflow_semaphore = asyncio.Semaphore(100)  # Max concurrent workflows
        self.agent_pools: Dict[str, asyncio.Queue] = {}
        
    async def acquire_workflow_slot(self) -> bool:
        """Acquire slot for new workflow execution."""
        return await self.workflow_semaphore.acquire()
    
    def release_workflow_slot(self) -> None:
        """Release workflow execution slot."""
        self.workflow_semaphore.release()
        
    async def get_agent(self, agent_type: str) -> 'BaseAgent':
        """Get agent from pool or create new instance."""
        if agent_type not in self.agent_pools:
            self.agent_pools[agent_type] = asyncio.Queue(maxsize=10)
            
        try:
            return self.agent_pools[agent_type].get_nowait()
        except asyncio.QueueEmpty:
            return await self._create_agent(agent_type)
    
    async def return_agent(self, agent_type: str, agent: 'BaseAgent') -> None:
        """Return agent to pool for reuse."""
        try:
            self.agent_pools[agent_type].put_nowait(agent)
        except asyncio.QueueFull:
            # Pool is full, discard agent
            await agent.cleanup()
```

## Monitoring and Observability

### Metrics Collection

```python
from prometheus_client import Counter, Histogram, Gauge
import time

# Prometheus metrics
workflow_counter = Counter('workflows_total', 'Total workflows executed', ['status'])
workflow_duration = Histogram('workflow_duration_seconds', 'Workflow execution duration')
active_workflows = Gauge('active_workflows', 'Currently active workflows')
agent_execution_time = Histogram('agent_execution_seconds', 'Agent execution time', ['agent_type'])

class MetricsCollector:
    """Collects and exports engine metrics."""
    
    def record_workflow_started(self, workflow_id: UUID) -> None:
        """Record workflow start event."""
        active_workflows.inc()
        
    def record_workflow_completed(self, workflow_id: UUID, status: str, duration: float) -> None:
        """Record workflow completion event."""
        workflow_counter.labels(status=status).inc()
        workflow_duration.observe(duration)
        active_workflows.dec()
        
    def record_agent_execution(self, agent_type: str, duration: float) -> None:
        """Record agent execution metrics."""
        agent_execution_time.labels(agent_type=agent_type).observe(duration)
```

## Deployment Architecture

### Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: langgraph-engine
  labels:
    app: langgraph-engine
spec:
  replicas: 3
  selector:
    matchLabels:
      app: langgraph-engine
  template:
    metadata:
      labels:
        app: langgraph-engine
    spec:
      containers:
      - name: engine
        image: langgraph-engine:latest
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
        resources:
          requests:
            memory: "2Gi"
            cpu: "1000m"
          limits:
            memory: "4Gi"
            cpu: "2000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 8000
          initialDelaySeconds: 5
          periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: langgraph-engine-service
spec:
  selector:
    app: langgraph-engine
  ports:
  - name: http
    port: 80
    targetPort: 8000
  - name: metrics
    port: 9090
    targetPort: 9090
  type: LoadBalancer
```

## Testing Strategy

### Unit Tests

```python
import pytest
from unittest.mock import AsyncMock, MagicMock
from langgraph_engine.core import LangGraphEngine, WorkflowConfig

@pytest.fixture
async def engine():
    """Create test engine instance."""
    state_manager = AsyncMock()
    agent_orchestrator = AsyncMock()
    event_manager = AsyncMock()
    
    config = {
        "execution": {"max_concurrent_workflows": 10},
        "database": {"pool_size": 5},
        "cache": {"pool_size": 5}
    }
    
    return LangGraphEngine(
        config=config,
        state_manager=state_manager,
        agent_orchestrator=agent_orchestrator,
        event_manager=event_manager
    )

@pytest.mark.asyncio
async def test_start_workflow_success(engine):
    """Test successful workflow start."""
    workflow_config = WorkflowConfig(
        id=uuid.uuid4(),
        name="test-workflow",
        template_id="test-template",
        parameters={"key": "value"}
    )
    
    workflow_id = await engine.start_workflow(workflow_config)
    
    assert workflow_id == workflow_config.id
    engine.state_manager.save_workflow_state.assert_called_once()
    engine.event_manager.emit_event.assert_called_with(
        "workflow.started",
        {"workflow_id": workflow_config.id}
    )
```

### Integration Tests

```python
@pytest.mark.integration
async def test_full_workflow_execution():
    """Test complete workflow execution flow."""
    # Setup real dependencies
    engine = await create_real_engine()
    
    # Create and start workflow
    workflow_config = WorkflowConfig(
        id=uuid.uuid4(),
        name="integration-test",
        template_id="simple-workflow",
        parameters={}
    )
    
    workflow_id = await engine.start_workflow(workflow_config)
    
    # Wait for completion
    timeout = 60
    start_time = time.time()
    
    while time.time() - start_time < timeout:
        state = await engine.state_manager.load_workflow_state(workflow_id)
        if state.status in [WorkflowStatus.COMPLETED, WorkflowStatus.FAILED]:
            break
        await asyncio.sleep(1)
    
    # Verify final state
    final_state = await engine.state_manager.load_workflow_state(workflow_id)
    assert final_state.status == WorkflowStatus.COMPLETED
    assert len(final_state.step_history) > 0
```

## Security Considerations

### Authentication and Authorization

```python
class SecurityManager:
    """Manages engine security policies and controls."""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.encryption_key = config["security"]["encryption_key"]
        
    async def authenticate_request(self, token: str) -> Optional[Dict[str, Any]]:
        """Authenticate API request."""
        # Implement JWT validation
        pass
        
    async def authorize_workflow_access(
        self, 
        user: Dict[str, Any], 
        workflow_id: UUID,
        action: str
    ) -> bool:
        """Check if user can perform action on workflow."""
        # Implement RBAC logic
        pass
        
    def encrypt_sensitive_data(self, data: Dict[str, Any]) -> str:
        """Encrypt sensitive workflow data."""
        # Implement encryption
        pass
        
    def decrypt_sensitive_data(self, encrypted_data: str) -> Dict[str, Any]:
        """Decrypt sensitive workflow data."""
        # Implement decryption
        pass
```