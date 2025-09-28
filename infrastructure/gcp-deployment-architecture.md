# Google Cloud Deployment Architecture for Multi-Agent Workflow System

## Table of Contents
1. [Cloud Architecture Overview](#cloud-architecture-overview)
2. [High Availability Strategy](#high-availability-strategy)
3. [Scalability Design](#scalability-design)
4. [Reliability Implementation](#reliability-implementation)
5. [Google Cloud Services Integration](#google-cloud-services-integration)
6. [Infrastructure as Code](#infrastructure-as-code)
7. [Monitoring and Observability](#monitoring-and-observability)
8. [Disaster Recovery](#disaster-recovery)
9. [Security Implementation](#security-implementation)
10. [Cost Optimization](#cost-optimization)

## Cloud Architecture Overview

### Multi-Region Architecture

```mermaid
graph TB
    subgraph "Global Load Balancer"
        GLB[Google Cloud Load Balancer]
        CDN[Cloud CDN]
    end
    
    subgraph "Primary Region: us-central1"
        subgraph "Production Cluster"
            GKE1[GKE Autopilot Cluster]
            subgraph "Workload Pods"
                API1[API Servers]
                ORCH1[Orchestrator]
                AGENTS1[Agent Pool]
                WEB1[Web Dashboard]
            end
        end
        
        subgraph "Data Layer - Primary"
            PSQL1[(Cloud SQL PostgreSQL)]
            REDIS1[(Memorystore Redis)]
            FS1[Cloud Storage]
        end
        
        subgraph "Supporting Services - Primary"
            PUB1[Pub/Sub]
            SECRET1[Secret Manager]
            IAM1[Cloud IAM]
        end
    end
    
    subgraph "Secondary Region: us-east1"
        subgraph "Standby Cluster"
            GKE2[GKE Autopilot Cluster]
            subgraph "Standby Pods"
                API2[API Servers]
                ORCH2[Orchestrator]
                AGENTS2[Agent Pool]
                WEB2[Web Dashboard]
            end
        end
        
        subgraph "Data Layer - Secondary"
            PSQL2[(Cloud SQL Read Replica)]
            REDIS2[(Memorystore Redis)]
            FS2[Cloud Storage Replication]
        end
        
        subgraph "Supporting Services - Secondary"
            PUB2[Pub/Sub]
            SECRET2[Secret Manager]
        end
    end
    
    subgraph "Monitoring & Operations"
        MON[Cloud Monitoring]
        LOG[Cloud Logging]
        TRACE[Cloud Trace]
        ERROR[Error Reporting]
        ALERT[Alerting Policy]
    end
    
    GLB --> GKE1
    GLB --> GKE2
    CDN --> GLB
    
    GKE1 --> PSQL1
    GKE1 --> REDIS1
    GKE1 --> FS1
    GKE1 --> PUB1
    
    GKE2 --> PSQL2
    GKE2 --> REDIS2
    GKE2 --> FS2
    GKE2 --> PUB2
    
    PSQL1 -.-> PSQL2
    FS1 -.-> FS2
    
    GKE1 --> MON
    GKE2 --> MON
    MON --> ALERT
```

## High Availability Strategy

### 1. Multi-Region Deployment

```yaml
# terraform/main.tf - Multi-region setup
resource "google_container_cluster" "primary" {
  name     = "workflow-primary"
  location = "us-central1"
  
  # Enable Autopilot for managed infrastructure
  enable_autopilot = true
  
  # High availability configuration
  node_locations = [
    "us-central1-a",
    "us-central1-b", 
    "us-central1-c"
  ]
  
  # Network configuration for HA
  network    = google_compute_network.vpc.name
  subnetwork = google_compute_subnetwork.primary.name
  
  # Enable workload identity
  workload_identity_config {
    workload_pool = "${var.project_id}.svc.id.goog"
  }
  
  # Maintenance policy for minimal disruption
  maintenance_policy {
    recurring_window {
      start_time = "2024-01-01T09:00:00Z"
      end_time   = "2024-01-01T17:00:00Z"
      recurrence = "FREQ=WEEKLY;BYDAY=SA"
    }
  }
}

resource "google_container_cluster" "secondary" {
  name     = "workflow-secondary"
  location = "us-east1"
  
  enable_autopilot = true
  
  node_locations = [
    "us-east1-a",
    "us-east1-b",
    "us-east1-c"
  ]
  
  network    = google_compute_network.vpc.name
  subnetwork = google_compute_subnetwork.secondary.name
  
  workload_identity_config {
    workload_pool = "${var.project_id}.svc.id.goog"
  }
}
```

### 2. Database High Availability

```yaml
# Cloud SQL PostgreSQL with HA configuration
resource "google_sql_database_instance" "primary" {
  name             = "workflow-db-primary"
  database_version = "POSTGRES_15"
  region          = "us-central1"
  
  settings {
    tier              = "db-custom-4-16384"
    availability_type = "REGIONAL"  # Enables automatic failover
    
    backup_configuration {
      enabled                        = true
      start_time                     = "03:00"
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
      backup_retention_settings {
        retained_backups = 30
      }
    }
    
    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.vpc.id
      require_ssl     = true
    }
    
    database_flags {
      name  = "max_connections"
      value = "200"
    }
    
    database_flags {
      name  = "shared_preload_libraries"
      value = "pg_stat_statements"
    }
  }
  
  # Deletion protection
  deletion_protection = true
}

# Read replica in secondary region
resource "google_sql_database_instance" "replica" {
  name                 = "workflow-db-replica"
  database_version     = "POSTGRES_15"
  region              = "us-east1"
  master_instance_name = google_sql_database_instance.primary.name
  
  replica_configuration {
    failover_target = true
  }
  
  settings {
    tier              = "db-custom-4-16384"
    availability_type = "ZONAL"
    
    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.vpc.id
    }
  }
}
```

### 3. Application-Level HA Configuration

```yaml
# kubernetes/deployments/orchestrator-ha.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: workflow-orchestrator
  namespace: workflow-system
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 1
      maxSurge: 1
  selector:
    matchLabels:
      app: workflow-orchestrator
  template:
    metadata:
      labels:
        app: workflow-orchestrator
    spec:
      # Pod anti-affinity for distribution across nodes
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
          - weight: 100
            podAffinityTerm:
              labelSelector:
                matchExpressions:
                - key: app
                  operator: In
                  values:
                  - workflow-orchestrator
              topologyKey: kubernetes.io/hostname
      
      containers:
      - name: orchestrator
        image: gcr.io/PROJECT_ID/workflow-orchestrator:latest
        ports:
        - containerPort: 8000
          name: http
        
        # Resource requests and limits for guaranteed QoS
        resources:
          requests:
            memory: "1Gi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "1000m"
        
        # Health checks
        livenessProbe:
          httpGet:
            path: /health
            port: http
          initialDelaySeconds: 30
          periodSeconds: 10
          timeoutSeconds: 5
          failureThreshold: 3
        
        readinessProbe:
          httpGet:
            path: /ready
            port: http
          initialDelaySeconds: 5
          periodSeconds: 5
          timeoutSeconds: 3
          failureThreshold: 3
        
        # Graceful shutdown
        lifecycle:
          preStop:
            exec:
              command: ["/bin/sh", "-c", "sleep 15"]
        
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: url
        - name: REDIS_URL
          value: "redis://redis-service:6379"
        - name: REGION
          valueFrom:
            fieldRef:
              fieldPath: metadata.annotations['topology.gke.io/zone']

---
# Service with session affinity for stateful operations
apiVersion: v1
kind: Service
metadata:
  name: orchestrator-service
  annotations:
    cloud.google.com/backend-config: '{"default": "orchestrator-backendconfig"}'
spec:
  selector:
    app: workflow-orchestrator
  ports:
  - name: http
    port: 80
    targetPort: 8000
  sessionAffinity: ClientIP
  sessionAffinityConfig:
    clientIP:
      timeoutSeconds: 300

---
# Backend configuration for health checking
apiVersion: cloud.google.com/v1
kind: BackendConfig
metadata:
  name: orchestrator-backendconfig
spec:
  healthCheck:
    checkIntervalSec: 10
    timeoutSec: 5
    healthyThreshold: 1
    unhealthyThreshold: 3
    type: HTTP
    requestPath: /health
  sessionAffinity:
    affinityType: "CLIENT_IP"
    affinityCookieTtlSec: 300
```

## Scalability Design

### 1. Horizontal Pod Autoscaler (HPA)

```yaml
# kubernetes/hpa/agent-pool-hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: agent-pool-hpa
  namespace: workflow-system
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: agent-pool
  minReplicas: 3
  maxReplicas: 50
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
  - type: Pods
    pods:
      metric:
        name: active_workflows
      target:
        type: AverageValue
        averageValue: "5"
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Percent
        value: 50
        periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
      - type: Percent
        value: 100
        periodSeconds: 30
      - type: Pods
        value: 5
        periodSeconds: 30
      selectPolicy: Max

---
# Vertical Pod Autoscaler for right-sizing
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: agent-pool-vpa
spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: agent-pool
  updatePolicy:
    updateMode: "Auto"
  resourcePolicy:
    containerPolicies:
    - containerName: agent
      maxAllowed:
        cpu: "4"
        memory: "8Gi"
      minAllowed:
        cpu: "100m"
        memory: "256Mi"
```

### 2. Cloud SQL Connection Pooling

```yaml
# Cloud SQL Proxy with connection pooling
apiVersion: apps/v1
kind: Deployment
metadata:
  name: sql-proxy
spec:
  replicas: 2
  selector:
    matchLabels:
      app: sql-proxy
  template:
    metadata:
      labels:
        app: sql-proxy
    spec:
      serviceAccountName: sql-proxy-sa
      containers:
      - name: sql-proxy
        image: gcr.io/cloudsql-docker/gce-proxy:latest
        command:
        - "/cloud_sql_proxy"
        - "-instances=$(INSTANCE_CONNECTION_NAME)=tcp:0.0.0.0:5432"
        - "-credential_file=/secrets/service_account.json"
        env:
        - name: INSTANCE_CONNECTION_NAME
          value: "PROJECT_ID:us-central1:workflow-db-primary"
        volumeMounts:
        - name: service-account
          mountPath: /secrets
          readOnly: true
        ports:
        - containerPort: 5432
        resources:
          requests:
            memory: "256Mi"
            cpu: "100m"
          limits:
            memory: "512Mi"
            cpu: "200m"
      
      # PgBouncer for connection pooling
      - name: pgbouncer
        image: pgbouncer/pgbouncer:latest
        env:
        - name: DATABASES_HOST
          value: "localhost"
        - name: DATABASES_PORT
          value: "5432"
        - name: DATABASES_USER
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: username
        - name: DATABASES_PASSWORD
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: password
        - name: DATABASES_DBNAME
          value: "workflow_db"
        - name: POOL_MODE
          value: "transaction"
        - name: MAX_CLIENT_CONN
          value: "1000"
        - name: DEFAULT_POOL_SIZE
          value: "100"
        ports:
        - containerPort: 6432
        resources:
          requests:
            memory: "128Mi"
            cpu: "50m"
          limits:
            memory: "256Mi"
            cpu: "100m"
      
      volumes:
      - name: service-account
        secret:
          secretName: sql-proxy-credentials
```

### 3. Agent Pool Auto-Scaling

```python
# Enhanced agent pool manager with GCP integration
import asyncio
from google.cloud import container_v1
from google.cloud import monitoring_v3
from kubernetes import client as k8s_client

class GCPAgentPoolManager:
    """
    Advanced agent pool management with GCP integration
    """
    
    def __init__(self):
        self.gke_client = container_v1.ClusterManagerClient()
        self.monitoring_client = monitoring_v3.MetricServiceClient()
        self.k8s_apps_v1 = k8s_client.AppsV1Api()
        
    async def auto_scale_based_on_workload(self):
        """
        Intelligent auto-scaling based on multiple metrics
        """
        
        # Get current metrics
        metrics = await self._get_comprehensive_metrics()
        
        # Calculate required capacity
        required_capacity = await self._calculate_required_capacity(metrics)
        
        # Scale agent pools
        for agent_type, capacity in required_capacity.items():
            current_replicas = await self._get_current_replicas(agent_type)
            
            if capacity > current_replicas * 1.2:  # Scale up threshold
                await self._scale_deployment(agent_type, min(capacity, current_replicas * 2))
            elif capacity < current_replicas * 0.7:  # Scale down threshold
                await self._scale_deployment(agent_type, max(capacity, 1))
    
    async def _get_comprehensive_metrics(self) -> dict:
        """
        Collect metrics from multiple sources
        """
        
        # Queue depth from Pub/Sub
        queue_metrics = await self._get_pubsub_metrics()
        
        # Resource utilization from GKE
        resource_metrics = await self._get_gke_metrics()
        
        # Application metrics from custom metrics
        app_metrics = await self._get_application_metrics()
        
        return {
            "queue_depth": queue_metrics,
            "resource_utilization": resource_metrics,
            "application_metrics": app_metrics
        }
    
    async def _calculate_required_capacity(self, metrics: dict) -> dict:
        """
        Calculate required capacity for each agent type
        """
        
        capacity = {}
        
        for agent_type in ["architect", "developer", "qa", "devops", "security"]:
            # Base calculation on queue depth
            queue_depth = metrics["queue_depth"].get(f"{agent_type}_queue", 0)
            base_capacity = max(1, queue_depth // 5)  # 5 tasks per agent
            
            # Adjust for resource constraints
            cpu_util = metrics["resource_utilization"].get("cpu", 0)
            memory_util = metrics["resource_utilization"].get("memory", 0)
            
            if cpu_util > 80 or memory_util > 80:
                base_capacity = int(base_capacity * 1.5)
            
            # Consider time-based scaling
            current_hour = datetime.now().hour
            if 9 <= current_hour <= 17:  # Business hours
                base_capacity = int(base_capacity * 1.3)
            
            capacity[agent_type] = base_capacity
        
        return capacity
    
    async def _scale_deployment(self, agent_type: str, target_replicas: int):
        """
        Scale Kubernetes deployment
        """
        
        deployment_name = f"{agent_type}-agent"
        
        try:
            # Get current deployment
            deployment = self.k8s_apps_v1.read_namespaced_deployment(
                name=deployment_name,
                namespace="workflow-system"
            )
            
            # Update replica count
            deployment.spec.replicas = target_replicas
            
            # Apply update
            self.k8s_apps_v1.patch_namespaced_deployment(
                name=deployment_name,
                namespace="workflow-system",
                body=deployment
            )
            
            logger.info(f"Scaled {agent_type} agent to {target_replicas} replicas")
            
        except Exception as e:
            logger.error(f"Failed to scale {agent_type} agent: {e}")
```

## Reliability Implementation

### 1. Circuit Breaker Pattern

```python
import asyncio
from enum import Enum
from dataclasses import dataclass
from typing import Optional, Callable, Any
import time

class CircuitState(Enum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"

@dataclass
class CircuitBreakerConfig:
    failure_threshold: int = 5
    recovery_timeout: int = 60
    expected_exception: type = Exception
    success_threshold: int = 3

class CircuitBreaker:
    """
    Circuit breaker for external service calls
    """
    
    def __init__(self, config: CircuitBreakerConfig):
        self.config = config
        self.state = CircuitState.CLOSED
        self.failure_count = 0
        self.success_count = 0
        self.last_failure_time = None
        
    async def call(self, func: Callable, *args, **kwargs) -> Any:
        """
        Execute function with circuit breaker protection
        """
        
        if self.state == CircuitState.OPEN:
            if self._should_attempt_reset():
                self.state = CircuitState.HALF_OPEN
                self.success_count = 0
            else:
                raise CircuitBreakerOpenException("Circuit breaker is open")
        
        try:
            result = await func(*args, **kwargs)
            self._on_success()
            return result
            
        except self.config.expected_exception as e:
            self._on_failure()
            raise e
    
    def _should_attempt_reset(self) -> bool:
        """Check if circuit should attempt to reset"""
        return (
            self.last_failure_time and 
            time.time() - self.last_failure_time >= self.config.recovery_timeout
        )
    
    def _on_success(self):
        """Handle successful call"""
        if self.state == CircuitState.HALF_OPEN:
            self.success_count += 1
            if self.success_count >= self.config.success_threshold:
                self.state = CircuitState.CLOSED
                self.failure_count = 0
        else:
            self.failure_count = 0
    
    def _on_failure(self):
        """Handle failed call"""
        self.failure_count += 1
        self.last_failure_time = time.time()
        
        if self.failure_count >= self.config.failure_threshold:
            self.state = CircuitState.OPEN

# Usage in agent implementations
class ReliableAgentBase(BaseAgent):
    """
    Base agent with reliability features
    """
    
    def __init__(self, config: dict):
        super().__init__(config)
        
        # Circuit breakers for external services
        self.llm_circuit_breaker = CircuitBreaker(
            CircuitBreakerConfig(failure_threshold=3, recovery_timeout=30)
        )
        self.db_circuit_breaker = CircuitBreaker(
            CircuitBreakerConfig(failure_threshold=5, recovery_timeout=60)
        )
        
    async def call_llm_with_retry(self, prompt: str, max_retries: int = 3) -> str:
        """
        Call LLM with circuit breaker and retry logic
        """
        
        for attempt in range(max_retries + 1):
            try:
                return await self.llm_circuit_breaker.call(
                    self._call_llm_api, prompt
                )
            except CircuitBreakerOpenException:
                # Use fallback or cached response
                return await self._get_fallback_response(prompt)
            except Exception as e:
                if attempt == max_retries:
                    raise e
                
                # Exponential backoff
                await asyncio.sleep(2 ** attempt)
        
    async def _call_llm_api(self, prompt: str) -> str:
        """Actual LLM API call"""
        # Implementation here
        pass
    
    async def _get_fallback_response(self, prompt: str) -> str:
        """Fallback response when LLM is unavailable"""
        # Return cached or template-based response
        pass
```

### 2. Retry Mechanisms with Exponential Backoff

```python
import asyncio
import random
from typing import Callable, Any, Optional
from functools import wraps

class RetryConfig:
    def __init__(
        self,
        max_attempts: int = 3,
        base_delay: float = 1.0,
        max_delay: float = 60.0,
        exponential_base: float = 2.0,
        jitter: bool = True
    ):
        self.max_attempts = max_attempts
        self.base_delay = base_delay
        self.max_delay = max_delay
        self.exponential_base = exponential_base
        self.jitter = jitter

def retry_with_backoff(config: RetryConfig):
    """
    Decorator for retry with exponential backoff
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(*args, **kwargs) -> Any:
            last_exception = None
            
            for attempt in range(config.max_attempts):
                try:
                    return await func(*args, **kwargs)
                except Exception as e:
                    last_exception = e
                    
                    if attempt == config.max_attempts - 1:
                        break
                    
                    # Calculate delay with exponential backoff
                    delay = min(
                        config.base_delay * (config.exponential_base ** attempt),
                        config.max_delay
                    )
                    
                    # Add jitter to prevent thundering herd
                    if config.jitter:
                        delay *= (0.5 + random.random() * 0.5)
                    
                    await asyncio.sleep(delay)
            
            raise last_exception
        
        return wrapper
    return decorator

# Usage in workflow components
class ReliableWorkflowManager:
    """
    Workflow manager with comprehensive retry logic
    """
    
    @retry_with_backoff(RetryConfig(max_attempts=5, base_delay=2.0))
    async def start_workflow(self, workflow_config: dict) -> str:
        """Start workflow with retry logic"""
        return await self._create_workflow_instance(workflow_config)
    
    @retry_with_backoff(RetryConfig(max_attempts=3, base_delay=1.0))
    async def save_checkpoint(self, workflow_id: str, state: dict) -> bool:
        """Save workflow checkpoint with retry"""
        return await self._persist_checkpoint(workflow_id, state)
    
    @retry_with_backoff(RetryConfig(max_attempts=10, base_delay=0.5, max_delay=30.0))
    async def send_notification(self, message: dict) -> bool:
        """Send notification with aggressive retry"""
        return await self._publish_notification(message)
```

### 3. Health Checks and Self-Healing

```yaml
# kubernetes/health-monitoring.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: health-check-config
data:
  health_check.py: |
    import asyncio
    import aiohttp
    import logging
    from datetime import datetime, timedelta
    
    class HealthChecker:
        async def comprehensive_health_check(self):
            """Perform comprehensive health checks"""
            
            checks = {
                'database': await self.check_database(),
                'redis': await self.check_redis(),
                'pubsub': await self.check_pubsub(),
                'storage': await self.check_storage(),
                'agents': await self.check_agents()
            }
            
            # Calculate overall health
            healthy_services = sum(1 for status in checks.values() if status)
            health_percentage = (healthy_services / len(checks)) * 100
            
            return {
                'overall_health': health_percentage,
                'services': checks,
                'timestamp': datetime.utcnow().isoformat()
            }
        
        async def self_heal(self, failed_components: list):
            """Attempt to self-heal failed components"""
            
            for component in failed_components:
                if component == 'database':
                    await self.restart_db_connections()
                elif component == 'redis':
                    await self.flush_redis_cache()
                elif component == 'agents':
                    await self.restart_failed_agents()

---
# Startup probe for complex initialization
apiVersion: apps/v1
kind: Deployment
metadata:
  name: workflow-orchestrator
spec:
  template:
    spec:
      containers:
      - name: orchestrator
        image: workflow-orchestrator:latest
        
        # Startup probe for slow-starting applications
        startupProbe:
          httpGet:
            path: /startup
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 10
          timeoutSeconds: 5
          failureThreshold: 30  # Allow 5 minutes for startup
        
        # Liveness probe for ongoing health
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 30
          timeoutSeconds: 10
          failureThreshold: 3
        
        # Readiness probe for traffic routing
        readinessProbe:
          httpGet:
            path: /ready
            port: 8000
          initialDelaySeconds: 5
          periodSeconds: 5
          timeoutSeconds: 3
          failureThreshold: 3
```

## Google Cloud Services Integration

### 1. Pub/Sub for Reliable Messaging

```python
from google.cloud import pubsub_v1
from google.cloud.pubsub_v1.types import PubsubMessage
import json
import asyncio

class ReliableMessageQueue:
    """
    Reliable message queue using Cloud Pub/Sub
    """
    
    def __init__(self, project_id: str):
        self.project_id = project_id
        self.publisher = pubsub_v1.PublisherClient()
        self.subscriber = pubsub_v1.SubscriberClient()
        
    async def publish_workflow_event(self, event_type: str, workflow_id: str, data: dict):
        """
        Publish workflow events with retry and ordering
        """
        
        topic_path = self.publisher.topic_path(self.project_id, f"workflow-{event_type}")
        
        message_data = json.dumps({
            "workflow_id": workflow_id,
            "event_type": event_type,
            "data": data,
            "timestamp": datetime.utcnow().isoformat()
        }).encode()
        
        # Publish with ordering key for workflow events
        future = self.publisher.publish(
            topic_path, 
            message_data,
            ordering_key=workflow_id  # Ensures ordered delivery per workflow
        )
        
        try:
            message_id = await asyncio.wrap_future(future)
            logger.info(f"Published message {message_id} for workflow {workflow_id}")
            return message_id
        except Exception as e:
            logger.error(f"Failed to publish message: {e}")
            raise

# Terraform configuration for Pub/Sub
resource "google_pubsub_topic" "workflow_events" {
  for_each = toset([
    "workflow-started",
    "workflow-completed", 
    "workflow-failed",
    "agent-assigned",
    "stage-completed"
  ])
  
  name = each.value
  
  message_retention_duration = "86400s"  # 1 day retention
}

resource "google_pubsub_subscription" "workflow_processor" {
  for_each = google_pubsub_topic.workflow_events
  
  name  = "${each.key}-processor"
  topic = each.value.name
  
  # Dead letter policy for failed messages
  dead_letter_policy {
    dead_letter_topic = google_pubsub_topic.dead_letter.id
    max_delivery_attempts = 5
  }
  
  # Retry policy
  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "600s"
  }
  
  # Enable message ordering
  enable_message_ordering = true
  
  # Acknowledgment deadline
  ack_deadline_seconds = 60
}
```

### 2. Cloud Storage for Artifact Management

```python
from google.cloud import storage
from google.cloud.storage import transfer_manager
import asyncio
from typing import List, Optional

class CloudStorageArtifactManager:
    """
    Scalable artifact management using Cloud Storage
    """
    
    def __init__(self, bucket_name: str):
        self.client = storage.Client()
        self.bucket = self.client.bucket(bucket_name)
        
    async def upload_artifact_batch(self, artifacts: List[dict]) -> List[str]:
        """
        Batch upload artifacts with parallel processing
        """
        
        upload_tasks = []
        
        for artifact in artifacts:
            task = asyncio.create_task(
                self._upload_single_artifact(
                    artifact["path"],
                    artifact["content"],
                    artifact["metadata"]
                )
            )
            upload_tasks.append(task)
        
        # Execute uploads in parallel
        results = await asyncio.gather(*upload_tasks, return_exceptions=True)
        
        # Handle results and exceptions
        successful_uploads = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                logger.error(f"Failed to upload {artifacts[i]['path']}: {result}")
            else:
                successful_uploads.append(result)
        
        return successful_uploads
    
    async def _upload_single_artifact(self, path: str, content: bytes, metadata: dict) -> str:
        """
        Upload single artifact with metadata
        """
        
        blob = self.bucket.blob(path)
        
        # Set metadata
        blob.metadata = metadata
        blob.content_type = self._get_content_type(path)
        
        # Upload with retry
        for attempt in range(3):
            try:
                blob.upload_from_string(content)
                
                # Set lifecycle policy for cost optimization
                blob.lifecycle_management = {
                    "lifecycle": {
                        "rule": [{
                            "action": {"type": "SetStorageClass", "storageClass": "NEARLINE"},
                            "condition": {"age": 30}
                        }]
                    }
                }
                
                return blob.public_url
                
            except Exception as e:
                if attempt == 2:
                    raise e
                await asyncio.sleep(2 ** attempt)

# Terraform configuration for Cloud Storage
resource "google_storage_bucket" "workflow_artifacts" {
  name          = "${var.project_id}-workflow-artifacts"
  location      = "US"
  force_destroy = false
  
  # Versioning for artifact history
  versioning {
    enabled = true
  }
  
  # Lifecycle management for cost optimization
  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type          = "SetStorageClass"
      storage_class = "NEARLINE"
    }
  }
  
  lifecycle_rule {
    condition {
      age = 365
    }
    action {
      type          = "SetStorageClass" 
      storage_class = "COLDLINE"
    }
  }
  
  # Enable uniform bucket-level access
  uniform_bucket_level_access = true
  
  # Encryption
  encryption {
    default_kms_key_name = google_kms_crypto_key.storage_key.id
  }
  
  # CORS for web dashboard access
  cors {
    origin          = ["https://${var.domain_name}"]
    method          = ["GET", "HEAD", "PUT", "POST", "DELETE"]
    response_header = ["*"]
    max_age_seconds = 3600
  }
}
```

### 3. Cloud Monitoring and Alerting

```yaml
# terraform/monitoring.tf
resource "google_monitoring_alert_policy" "workflow_system_health" {
  display_name = "Workflow System Health"
  combiner     = "OR"
  
  conditions {
    display_name = "High Error Rate"
    
    condition_threshold {
      filter         = "resource.type=\"k8s_container\" AND resource.labels.container_name=\"workflow-orchestrator\""
      comparison     = "COMPARISON_GT"
      threshold_value = 0.05  # 5% error rate
      duration        = "300s"
      
      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_MEAN"
        group_by_fields = ["resource.labels.container_name"]
      }
    }
  }
  
  conditions {
    display_name = "High Response Time"
    
    condition_threshold {
      filter         = "resource.type=\"k8s_container\" AND metric.type=\"custom.googleapis.com/workflow/response_time\""
      comparison     = "COMPARISON_GT" 
      threshold_value = 5000  # 5 seconds
      duration        = "300s"
      
      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_MEAN"
      }
    }
  }
  
  # Notification channels
  notification_channels = [
    google_monitoring_notification_channel.email.name,
    google_monitoring_notification_channel.slack.name
  ]
  
  alert_strategy {
    auto_close = "86400s"  # Auto-close after 24 hours
  }
}

# Custom metrics for application monitoring
resource "google_monitoring_metric_descriptor" "workflow_queue_depth" {
  type        = "custom.googleapis.com/workflow/queue_depth"
  metric_kind = "GAUGE"
  value_type  = "INT64"
  description = "Number of workflows waiting in queue"
  
  labels {
    key         = "agent_type"
    value_type  = "STRING"
    description = "Type of agent (architect, developer, etc.)"
  }
}
```

## Infrastructure as Code

### Complete Terraform Configuration

```hcl
# terraform/main.tf
terraform {
  required_version = ">= 1.0"
  
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes" 
      version = "~> 2.23"
    }
  }
  
  # Remote state in Cloud Storage
  backend "gcs" {
    bucket = "terraform-state-workflow-system"
    prefix = "terraform/state"
  }
}

# Variables
variable "project_id" {
  description = "GCP Project ID"
  type        = string
}

variable "region" {
  description = "Primary GCP region"
  type        = string
  default     = "us-central1"
}

variable "secondary_region" {
  description = "Secondary GCP region for DR"
  type        = string
  default     = "us-east1"
}

# VPC Network
resource "google_compute_network" "vpc" {
  name                    = "workflow-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "primary" {
  name          = "workflow-subnet-primary"
  ip_cidr_range = "10.0.0.0/16"
  region        = var.region
  network       = google_compute_network.vpc.id
  
  # Enable private Google access
  private_ip_google_access = true
  
  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = "10.1.0.0/16"
  }
  
  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = "10.2.0.0/16"
  }
}

resource "google_compute_subnetwork" "secondary" {
  name          = "workflow-subnet-secondary"
  ip_cidr_range = "10.10.0.0/16"
  region        = var.secondary_region
  network       = google_compute_network.vpc.id
  
  private_ip_google_access = true
  
  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = "10.11.0.0/16"
  }
  
  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = "10.12.0.0/16"
  }
}

# Firewall rules
resource "google_compute_firewall" "allow_internal" {
  name    = "allow-internal"
  network = google_compute_network.vpc.name
  
  allow {
    protocol = "tcp"
    ports    = ["0-65535"]
  }
  
  allow {
    protocol = "udp"
    ports    = ["0-65535"]
  }
  
  source_ranges = ["10.0.0.0/8"]
}

# Cloud NAT for outbound internet access
resource "google_compute_router" "router" {
  name    = "workflow-router"
  region  = var.region
  network = google_compute_network.vpc.id
}

resource "google_compute_router_nat" "nat" {
  name   = "workflow-nat"
  router = google_compute_router.router.name
  region = var.region
  
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
}
```

## Monitoring and Observability

### Comprehensive Monitoring Stack

```python
# monitoring/metrics_collector.py
import asyncio
import time
from google.cloud import monitoring_v3
from google.cloud.monitoring_v3 import TimeSeries, Point, TimeInterval
from prometheus_client import Counter, Histogram, Gauge, start_http_server

class ComprehensiveMetricsCollector:
    """
    Unified metrics collection for the workflow system
    """
    
    def __init__(self, project_id: str):
        self.project_id = project_id
        self.monitoring_client = monitoring_v3.MetricServiceClient()
        
        # Prometheus metrics
        self.workflow_counter = Counter(
            'workflows_total', 
            'Total workflows processed',
            ['status', 'project_type']
        )
        
        self.agent_duration = Histogram(
            'agent_processing_duration_seconds',
            'Time spent processing in agents',
            ['agent_type', 'stage']
        )
        
        self.active_workflows = Gauge(
            'active_workflows',
            'Number of currently active workflows'
        )
        
        self.resource_usage = Gauge(
            'resource_usage_percent',
            'Resource usage percentage',
            ['resource_type', 'component']
        )
    
    async def collect_and_send_metrics(self):
        """
        Collect comprehensive metrics and send to Cloud Monitoring
        """
        
        # System metrics
        await self._collect_system_metrics()
        
        # Application metrics  
        await self._collect_application_metrics()
        
        # Business metrics
        await self._collect_business_metrics()
        
        # Performance metrics
        await self._collect_performance_metrics()
    
    async def _collect_system_metrics(self):
        """Collect system-level metrics"""
        
        # CPU and Memory usage
        cpu_usage = await self._get_cpu_usage()
        memory_usage = await self._get_memory_usage()
        
        # Update Prometheus gauges
        self.resource_usage.labels(
            resource_type='cpu', 
            component='system'
        ).set(cpu_usage)
        
        self.resource_usage.labels(
            resource_type='memory',
            component='system'
        ).set(memory_usage)
        
        # Send to Cloud Monitoring
        await self._send_custom_metric(
            'system/cpu_usage',
            cpu_usage,
            labels={'component': 'workflow-system'}
        )
    
    async def _send_custom_metric(self, metric_name: str, value: float, labels: dict = None):
        """Send custom metric to Cloud Monitoring"""
        
        project_name = f"projects/{self.project_id}"
        
        series = TimeSeries()
        series.metric.type = f"custom.googleapis.com/{metric_name}"
        
        if labels:
            for key, val in labels.items():
                series.metric.labels[key] = val
        
        series.resource.type = 'k8s_container'
        series.resource.labels['project_id'] = self.project_id
        
        # Create point
        now = time.time()
        seconds = int(now)
        nanos = int((now - seconds) * 10 ** 9)
        
        interval = TimeInterval()
        interval.end_time.seconds = seconds
        interval.end_time.nanos = nanos
        
        point = Point()
        point.interval = interval
        point.value.double_value = value
        
        series.points = [point]
        
        # Send to Cloud Monitoring
        self.monitoring_client.create_time_series(
            name=project_name,
            time_series=[series]
        )

# Start Prometheus metrics server
start_http_server(8080)
```

### Custom Dashboards

```json
{
  "displayName": "Workflow System Dashboard",
  "mosaicLayout": {
    "tiles": [
      {
        "width": 6,
        "height": 4,
        "widget": {
          "title": "Active Workflows",
          "xyChart": {
            "dataSets": [
              {
                "timeSeriesQuery": {
                  "timeSeriesFilter": {
                    "filter": "metric.type=\"custom.googleapis.com/workflow/active_count\"",
                    "aggregation": {
                      "alignmentPeriod": "60s",
                      "perSeriesAligner": "ALIGN_MEAN"
                    }
                  }
                }
              }
            ],
            "timeshiftDuration": "0s",
            "yAxis": {
              "label": "Count",
              "scale": "LINEAR"
            }
          }
        }
      },
      {
        "width": 6,
        "height": 4,
        "xPos": 6,
        "widget": {
          "title": "Agent Performance",
          "xyChart": {
            "dataSets": [
              {
                "timeSeriesQuery": {
                  "timeSeriesFilter": {
                    "filter": "metric.type=\"custom.googleapis.com/agent/processing_time\"",
                    "aggregation": {
                      "alignmentPeriod": "300s",
                      "perSeriesAligner": "ALIGN_MEAN",
                      "crossSeriesReducer": "REDUCE_MEAN",
                      "groupByFields": ["metric.label.agent_type"]
                    }
                  }
                }
              }
            ]
          }
        }
      }
    ]
  }
}
```

## Disaster Recovery

### Multi-Region Backup Strategy

```python
# disaster_recovery/backup_manager.py
import asyncio
from google.cloud import sql_v1
from google.cloud import storage
import json
from datetime import datetime, timedelta

class DisasterRecoveryManager:
    """
    Comprehensive disaster recovery management
    """
    
    def __init__(self, project_id: str, primary_region: str, secondary_region: str):
        self.project_id = project_id
        self.primary_region = primary_region
        self.secondary_region = secondary_region
        
        self.sql_client = sql_v1.SqlBackupRunsServiceClient()
        self.storage_client = storage.Client()
    
    async def create_comprehensive_backup(self) -> dict:
        """
        Create comprehensive system backup
        """
        
        backup_id = f"backup-{datetime.utcnow().strftime('%Y%m%d-%H%M%S')}"
        
        # Database backup
        db_backup = await self._backup_database()
        
        # Artifact backup
        artifact_backup = await self._backup_artifacts()
        
        # Configuration backup
        config_backup = await self._backup_configurations()
        
        # Workflow state backup
        state_backup = await self._backup_workflow_states()
        
        backup_manifest = {
            "backup_id": backup_id,
            "timestamp": datetime.utcnow().isoformat(),
            "components": {
                "database": db_backup,
                "artifacts": artifact_backup,
                "configurations": config_backup,
                "workflow_states": state_backup
            },
            "regions": {
                "primary": self.primary_region,
                "secondary": self.secondary_region
            }
        }
        
        # Store backup manifest
        await self._store_backup_manifest(backup_id, backup_manifest)
        
        return backup_manifest
    
    async def execute_disaster_recovery(self, backup_id: str) -> bool:
        """
        Execute complete disaster recovery procedure
        """
        
        try:
            # Load backup manifest
            manifest = await self._load_backup_manifest(backup_id)
            
            # Restore database
            await self._restore_database(manifest["components"]["database"])
            
            # Restore artifacts
            await self._restore_artifacts(manifest["components"]["artifacts"])
            
            # Restore configurations
            await self._restore_configurations(manifest["components"]["configurations"])
            
            # Restore workflow states
            await self._restore_workflow_states(manifest["components"]["workflow_states"])
            
            # Validate recovery
            validation_result = await self._validate_recovery()
            
            if validation_result["success"]:
                logger.info(f"Disaster recovery completed successfully for backup {backup_id}")
                return True
            else:
                logger.error(f"Disaster recovery validation failed: {validation_result['errors']}")
                return False
                
        except Exception as e:
            logger.error(f"Disaster recovery failed: {e}")
            return False
    
    async def _backup_database(self) -> dict:
        """Create database backup with cross-region replication"""
        
        # Trigger automated backup
        request = sql_v1.SqlBackupRunsInsertRequest(
            project=self.project_id,
            instance="workflow-db-primary",
            body=sql_v1.BackupRun(
                description=f"Automated DR backup {datetime.utcnow().isoformat()}",
                type_=sql_v1.BackupRun.Type.ON_DEMAND
            )
        )
        
        operation = self.sql_client.insert(request=request)
        
        # Wait for completion
        while not operation.done():
            await asyncio.sleep(10)
            operation = self.sql_client.get(
                project=self.project_id,
                operation=operation.name
            )
        
        return {
            "backup_id": operation.name,
            "status": "completed",
            "timestamp": datetime.utcnow().isoformat()
        }

# Terraform configuration for automated backups
resource "google_sql_backup_run" "automated_backup" {
  instance = google_sql_database_instance.primary.name
  
  # Schedule automated backups
  backup_configuration {
    enabled                        = true
    start_time                     = "03:00"
    point_in_time_recovery_enabled = true
    transaction_log_retention_days = 7
    
    backup_retention_settings {
      retained_backups = 30
      retention_unit   = "COUNT"
    }
  }
}

# Cross-region backup replication
resource "google_storage_bucket" "backup_replica" {
  name     = "${var.project_id}-dr-backups"
  location = var.secondary_region
  
  versioning {
    enabled = true
  }
  
  lifecycle_rule {
    condition {
      age = 90
    }
    action {
      type = "Delete"
    }
  }
}
```

This comprehensive Google Cloud deployment architecture ensures:

1. **High Availability**: Multi-region deployment with automatic failover
2. **Scalability**: Auto-scaling at multiple levels (pods, nodes, resources)
3. **Reliability**: Circuit breakers, retries, health checks, and self-healing
4. **Monitoring**: Comprehensive observability with Cloud Monitoring and custom metrics
5. **Disaster Recovery**: Automated backups and cross-region replication
6. **Security**: Multi-layered security with IAM, encryption, and network policies
7. **Cost Optimization**: Intelligent resource management and storage lifecycle policies

The architecture leverages Google Cloud's managed services to minimize operational overhead while maximizing system reliability and performance.