# AuthService & Tenant Management Service - Integration Guide

## Document Overview

This document provides comprehensive guidance on the integration architecture between AuthService and Tenant Management Service (TMS) in the CodeFlow AI platform. It defines communication patterns, data synchronization strategies, security protocols, and operational coordination between these critical microservices.

## Service Architecture Overview

### Service Separation Rationale

The CodeFlow AI platform separates authentication/authorization concerns from tenant management to achieve:

- **Security Isolation**: AuthService handles sensitive authentication data while TMS manages organizational context
- **Independent Scaling**: Authentication and tenant operations can scale independently based on different load patterns
- **Service Ownership**: Clear boundaries enable specialized teams to own and optimize each service
- **Compliance**: Separate audit trails and security controls for authentication vs. tenant data management
- **Technology Flexibility**: Services can use different technology stacks optimized for their specific needs

### Service Responsibilities

#### AuthService Responsibilities
- User authentication (login/logout)
- JWT token generation and validation
- Multi-factor authentication (MFA)
- Single Sign-On (SSO) integration
- Password management and security
- Role-based access control (RBAC)
- Security monitoring and threat detection
- API key management

#### Tenant Management Service Responsibilities
- Organization management and configuration
- User profiles and preferences
- Organization membership and teams
- Subscription and billing coordination
- Usage tracking and quotas
- Tenant context resolution
- Data governance and compliance
- Multi-tenant data isolation

## Integration Architecture

### High-Level Integration Flow

```mermaid
sequenceDiagram
    participant Client
    participant Gateway as API Gateway
    participant AuthSvc as AuthService
    participant TMS as Tenant Management Service
    participant DB as Databases

    Note over Client,DB: User Authentication & Profile Access Flow
    
    Client->>Gateway: Login Request
    Gateway->>AuthSvc: Validate Credentials
    AuthSvc->>DB: Query User Data
    AuthSvc-->>Gateway: JWT Token + User Context
    Gateway-->>Client: Authentication Response
    
    Client->>Gateway: Get Profile (with JWT)
    Gateway->>AuthSvc: Validate JWT Token
    AuthSvc-->>Gateway: Token Payload (user_id, org_id, roles)
    Gateway->>TMS: Get Profile (with validated context)
    TMS->>DB: Query Profile Data
    TMS-->>Gateway: Profile Response
    Gateway-->>Client: Profile Data
    
    Note over Client,DB: Organization Management Flow
    
    Client->>Gateway: Create Organization (with JWT)
    Gateway->>AuthSvc: Validate Token & Permissions
    AuthSvc-->>Gateway: Validated Context
    Gateway->>TMS: Create Organization
    TMS->>DB: Store Organization
    TMS->>AuthSvc: Notify User Role Assignment
    AuthSvc->>DB: Update User Roles
    AuthSvc-->>TMS: Role Assignment Complete
    TMS-->>Gateway: Organization Created
    Gateway-->>Client: Success Response
```

### Service Communication Patterns

#### 1. Synchronous Communication (REST APIs)

**AuthService → TMS Communication**
```http
# User profile synchronization
POST /internal/v1/users/sync
Content-Type: application/json
Authorization: Bearer <service-token>

{
  "user_id": "uuid",
  "email": "user@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "organization_id": "uuid",
  "event_type": "user_created"
}

# Role assignment coordination
POST /internal/v1/users/{user_id}/roles
Content-Type: application/json
Authorization: Bearer <service-token>

{
  "role_id": "uuid",
  "organization_id": "uuid",
  "assigned_by": "uuid",
  "expires_at": "2024-12-31T23:59:59Z"
}
```

**TMS → AuthService Communication**
```http
# Validate user permissions
GET /internal/v1/users/{user_id}/permissions?organization_id={org_id}&resource={resource}&action={action}
Authorization: Bearer <service-token>

Response:
{
  "allowed": true,
  "permissions": ["organizations.read", "users.write"],
  "roles": ["admin", "owner"]
}

# Organization context sharing
POST /internal/v1/organizations/context
Content-Type: application/json
Authorization: Bearer <service-token>

{
  "organization_id": "uuid",
  "user_id": "uuid",
  "context": {
    "organization_name": "Acme Corp",
    "subscription_tier": "enterprise",
    "features": ["sso", "advanced_permissions"]
  }
}
```

#### 2. Asynchronous Communication (Event-Driven)

**Event Types and Payloads**

```json
// User Lifecycle Events
{
  "event_type": "user.created",
  "event_id": "uuid",
  "timestamp": "2024-01-15T10:30:00Z",
  "source": "auth-service",
  "data": {
    "user_id": "uuid",
    "email": "user@example.com",
    "organization_id": "uuid",
    "roles": ["member"]
  }
}

{
  "event_type": "user.deleted",
  "event_id": "uuid",
  "timestamp": "2024-01-15T10:30:00Z",
  "source": "auth-service",
  "data": {
    "user_id": "uuid",
    "organization_id": "uuid",
    "deletion_reason": "account_deactivation"
  }
}

// Organization Events
{
  "event_type": "organization.created",
  "event_id": "uuid",
  "timestamp": "2024-01-15T10:30:00Z",
  "source": "tenant-management-service",
  "data": {
    "organization_id": "uuid",
    "name": "Acme Corp",
    "owner_id": "uuid",
    "subscription_tier": "professional"
  }
}

// Role Assignment Events
{
  "event_type": "role.assigned",
  "event_id": "uuid",
  "timestamp": "2024-01-15T10:30:00Z",
  "source": "auth-service",
  "data": {
    "user_id": "uuid",
    "role_id": "uuid",
    "organization_id": "uuid",
    "assigned_by": "uuid"
  }
}
```

## Data Synchronization Strategy

### User Data Consistency

#### Master Data Location
- **AuthService**: User authentication data (email, password, MFA settings, login history)
- **TMS**: User profile data (name, preferences, organization membership, teams)

#### Synchronization Patterns

**1. Event-Driven Synchronization**
```python
# AuthService publishes user events
class UserEventPublisher:
    async def publish_user_created(self, user: User) -> None:
        event = UserCreatedEvent(
            user_id=user.id,
            email=user.email,
            organization_id=user.organization_id,
            timestamp=datetime.utcnow()
        )
        await self.event_bus.publish(event)

# TMS subscribes to user events
class UserEventHandler:
    async def handle_user_created(self, event: UserCreatedEvent) -> None:
        profile = UserProfile(
            user_id=event.user_id,
            organization_id=event.organization_id,
            status="active"
        )
        await self.user_profile_service.create_profile(profile)
```

**2. API-Based Synchronization**
```python
# TMS queries AuthService for user context
class AuthServiceClient:
    async def get_user_context(self, user_id: UUID) -> UserContext:
        response = await self.http_client.get(
            f"/internal/v1/users/{user_id}/context",
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        return UserContext.parse_obj(response.json())

# AuthService queries TMS for organization context  
class TMSClient:
    async def get_organization_context(self, org_id: UUID) -> OrganizationContext:
        response = await self.http_client.get(
            f"/internal/v1/organizations/{org_id}/context",
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        return OrganizationContext.parse_obj(response.json())
```

### Data Consistency Guarantees

#### Eventual Consistency Model
- **User Creation**: AuthService creates user → TMS creates profile (eventual consistency)
- **Organization Updates**: TMS updates org → AuthService gets updated context (eventual consistency)
- **Role Changes**: AuthService updates roles → TMS reflects in team assignments (eventual consistency)

#### Strong Consistency Requirements
- **Authentication**: JWT validation requires real-time permission checking
- **Authorization**: Permission validation must be strongly consistent
- **Tenant Resolution**: Organization context resolution requires consistency

## Security Integration

### Service-to-Service Authentication

#### Service Authentication Flow
```python
class ServiceAuthentication:
    """Handles authentication between AuthService and TMS"""
    
    async def authenticate_service_request(self, request: Request) -> ServiceContext:
        # Extract service token from request
        token = self.extract_service_token(request)
        
        # Validate service token (shared secret or mutual TLS)
        if not await self.validate_service_token(token):
            raise UnauthorizedError("Invalid service token")
        
        # Extract service identity
        service_id = self.extract_service_identity(token)
        
        return ServiceContext(
            service_id=service_id,
            permissions=self.get_service_permissions(service_id)
        )
```

#### Mutual TLS Configuration
```yaml
# AuthService TLS configuration
authservice:
  tls:
    cert_file: /etc/certs/authservice.crt
    key_file: /etc/certs/authservice.key
    ca_file: /etc/certs/ca.crt
    verify_client: true

# TMS TLS configuration  
tenant-management:
  tls:
    cert_file: /etc/certs/tms.crt
    key_file: /etc/certs/tms.key
    ca_file: /etc/certs/ca.crt
    verify_client: true
```

### Token Validation Integration

#### JWT Token Validation Flow
```python
class JWTValidationService:
    """Coordinates JWT validation between services"""
    
    def __init__(self, auth_service_client: AuthServiceClient):
        self.auth_client = auth_service_client
    
    async def validate_request_token(self, token: str) -> TokenPayload:
        # TMS validates token via AuthService
        try:
            validation_result = await self.auth_client.validate_token(token)
            return TokenPayload(
                user_id=validation_result.user_id,
                organization_id=validation_result.organization_id,
                roles=validation_result.roles,
                permissions=validation_result.permissions
            )
        except TokenValidationError as e:
            raise UnauthorizedError(f"Invalid token: {str(e)}")
    
    async def check_organization_access(self, user_id: UUID, org_id: UUID) -> bool:
        # Verify user has access to organization
        membership = await self.organization_service.get_user_membership(
            user_id, org_id
        )
        return membership is not None and membership.status == "active"
```

## API Integration Specifications

### Internal API Contracts

#### AuthService Internal APIs

```yaml
# User Context API
GET /internal/v1/users/{user_id}/context:
  summary: Get user authentication context
  parameters:
    - name: user_id
      in: path
      required: true
      schema:
        type: string
        format: uuid
  responses:
    200:
      description: User context
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/UserContext'

# Token Validation API
POST /internal/v1/tokens/validate:
  summary: Validate JWT token
  requestBody:
    required: true
    content:
      application/json:
        schema:
          type: object
          properties:
            token:
              type: string
  responses:
    200:
      description: Token validation result
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/TokenValidationResult'

# Permission Check API
GET /internal/v1/permissions/check:
  summary: Check user permissions
  parameters:
    - name: user_id
      in: query
      required: true
      schema:
        type: string
        format: uuid
    - name: organization_id
      in: query  
      required: true
      schema:
        type: string
        format: uuid
    - name: resource
      in: query
      required: true
      schema:
        type: string
    - name: action
      in: query
      required: true
      schema:
        type: string
  responses:
    200:
      description: Permission check result
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/PermissionCheckResult'
```

#### TMS Internal APIs

```yaml
# Organization Context API
GET /internal/v1/organizations/{org_id}/context:
  summary: Get organization context
  parameters:
    - name: org_id
      in: path
      required: true
      schema:
        type: string
        format: uuid
  responses:
    200:
      description: Organization context
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/OrganizationContext'

# User Profile API
GET /internal/v1/users/{user_id}/profile:
  summary: Get user profile
  parameters:
    - name: user_id
      in: path
      required: true
      schema:
        type: string
        format: uuid
    - name: organization_id
      in: query
      required: true
      schema:
        type: string
        format: uuid
  responses:
    200:
      description: User profile
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/UserProfile'

# Tenant Resolution API
GET /internal/v1/tenants/resolve:
  summary: Resolve tenant from request context
  parameters:
    - name: domain
      in: query
      schema:
        type: string
    - name: user_id
      in: query
      schema:
        type: string
        format: uuid
  responses:
    200:
      description: Tenant resolution result
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/TenantContext'
```

### API Client Implementations

#### AuthService Client (Used by TMS)
```python
class AuthServiceClient:
    """Client for TMS to communicate with AuthService"""
    
    def __init__(self, base_url: str, service_token: str):
        self.base_url = base_url
        self.service_token = service_token
        self.http_client = httpx.AsyncClient()
    
    async def validate_token(self, token: str) -> TokenValidationResult:
        """Validate JWT token"""
        response = await self.http_client.post(
            f"{self.base_url}/internal/v1/tokens/validate",
            json={"token": token},
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        response.raise_for_status()
        return TokenValidationResult.parse_obj(response.json())
    
    async def check_permission(self, user_id: UUID, org_id: UUID, 
                             resource: str, action: str) -> bool:
        """Check user permissions"""
        response = await self.http_client.get(
            f"{self.base_url}/internal/v1/permissions/check",
            params={
                "user_id": str(user_id),
                "organization_id": str(org_id),
                "resource": resource,
                "action": action
            },
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        response.raise_for_status()
        result = response.json()
        return result.get("allowed", False)
    
    async def get_user_roles(self, user_id: UUID, org_id: UUID) -> List[Role]:
        """Get user roles in organization"""
        response = await self.http_client.get(
            f"{self.base_url}/internal/v1/users/{user_id}/roles",
            params={"organization_id": str(org_id)},
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        response.raise_for_status()
        return [Role.parse_obj(role) for role in response.json()["roles"]]
```

#### TMS Client (Used by AuthService)
```python
class TMSClient:
    """Client for AuthService to communicate with TMS"""
    
    def __init__(self, base_url: str, service_token: str):
        self.base_url = base_url
        self.service_token = service_token
        self.http_client = httpx.AsyncClient()
    
    async def get_organization_context(self, org_id: UUID) -> OrganizationContext:
        """Get organization context"""
        response = await self.http_client.get(
            f"{self.base_url}/internal/v1/organizations/{org_id}/context",
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        response.raise_for_status()
        return OrganizationContext.parse_obj(response.json())
    
    async def get_user_profile(self, user_id: UUID, org_id: UUID) -> UserProfile:
        """Get user profile"""
        response = await self.http_client.get(
            f"{self.base_url}/internal/v1/users/{user_id}/profile",
            params={"organization_id": str(org_id)},
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        response.raise_for_status()
        return UserProfile.parse_obj(response.json())
    
    async def sync_user_data(self, user_event: UserEvent) -> None:
        """Synchronize user data changes"""
        response = await self.http_client.post(
            f"{self.base_url}/internal/v1/users/sync",
            json=user_event.dict(),
            headers={"Authorization": f"Bearer {self.service_token}"}
        )
        response.raise_for_status()
```

## Error Handling and Resilience

### Error Handling Strategies

#### Circuit Breaker Pattern
```python
class CircuitBreaker:
    """Circuit breaker for service-to-service calls"""
    
    def __init__(self, failure_threshold: int = 5, recovery_timeout: int = 60):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.failure_count = 0
        self.last_failure_time = None
        self.state = "closed"  # closed, open, half-open
    
    async def call(self, func, *args, **kwargs):
        if self.state == "open":
            if time.time() - self.last_failure_time < self.recovery_timeout:
                raise ServiceUnavailableError("Circuit breaker is open")
            else:
                self.state = "half-open"
        
        try:
            result = await func(*args, **kwargs)
            if self.state == "half-open":
                self.state = "closed"
                self.failure_count = 0
            return result
        except Exception as e:
            self.failure_count += 1
            self.last_failure_time = time.time()
            
            if self.failure_count >= self.failure_threshold:
                self.state = "open"
            
            raise e
```

#### Retry Logic with Exponential Backoff
```python
async def retry_with_backoff(func, max_retries: int = 3, base_delay: float = 1.0):
    """Retry function with exponential backoff"""
    for attempt in range(max_retries + 1):
        try:
            return await func()
        except Exception as e:
            if attempt == max_retries:
                raise e
            
            delay = base_delay * (2 ** attempt)
            await asyncio.sleep(delay)
```

### Fallback Strategies

#### AuthService Unavailable
```python
class AuthServiceFallback:
    """Fallback strategies when AuthService is unavailable"""
    
    async def validate_token_with_cache(self, token: str) -> Optional[TokenPayload]:
        """Use cached token validation when AuthService is down"""
        try:
            # Try AuthService first
            return await self.auth_client.validate_token(token)
        except ServiceUnavailableError:
            # Fallback to cached validation
            cached_payload = await self.cache.get(f"token:{token}")
            if cached_payload and not self.is_token_expired(cached_payload):
                return TokenPayload.parse_obj(cached_payload)
            else:
                raise UnauthorizedError("Cannot validate token - service unavailable")
    
    async def check_permission_with_cache(self, user_id: UUID, org_id: UUID, 
                                        resource: str, action: str) -> bool:
        """Use cached permissions when AuthService is down"""
        cache_key = f"permission:{user_id}:{org_id}:{resource}:{action}"
        try:
            return await self.auth_client.check_permission(user_id, org_id, resource, action)
        except ServiceUnavailableError:
            cached_result = await self.cache.get(cache_key)
            return cached_result if cached_result is not None else False
```

#### TMS Unavailable
```python
class TMSFallback:
    """Fallback strategies when TMS is unavailable"""
    
    async def get_organization_context_with_cache(self, org_id: UUID) -> OrganizationContext:
        """Use cached organization context when TMS is down"""
        try:
            return await self.tms_client.get_organization_context(org_id)
        except ServiceUnavailableError:
            cached_context = await self.cache.get(f"org_context:{org_id}")
            if cached_context:
                return OrganizationContext.parse_obj(cached_context)
            else:
                # Return minimal context for basic operations
                return OrganizationContext(
                    organization_id=org_id,
                    name="Unknown Organization",
                    status="unknown"
                )
```

## Monitoring and Observability

### Metrics Collection

#### Service Integration Metrics
```python
# Prometheus metrics for service integration
from prometheus_client import Counter, Histogram, Gauge

# API call metrics
service_api_calls_total = Counter(
    'service_api_calls_total',
    'Total service API calls',
    ['source_service', 'target_service', 'endpoint', 'status']
)

service_api_duration_seconds = Histogram(
    'service_api_duration_seconds',
    'Service API call duration',
    ['source_service', 'target_service', 'endpoint']
)

# Synchronization metrics
data_sync_events_total = Counter(
    'data_sync_events_total',
    'Total data synchronization events',
    ['event_type', 'source_service', 'status']
)

data_sync_lag_seconds = Gauge(
    'data_sync_lag_seconds',
    'Data synchronization lag',
    ['source_service', 'target_service', 'data_type']
)

# Circuit breaker metrics
circuit_breaker_state = Gauge(
    'circuit_breaker_state',
    'Circuit breaker state (0=closed, 1=open, 2=half-open)',
    ['service_name', 'target_service']
)
```

#### Health Check Integration
```python
class IntegrationHealthCheck:
    """Health check for service integration"""
    
    async def check_auth_service_health(self) -> HealthStatus:
        try:
            response = await self.auth_client.health_check()
            return HealthStatus.HEALTHY if response.status == "ok" else HealthStatus.DEGRADED
        except Exception as e:
            return HealthStatus.UNHEALTHY
    
    async def check_tms_health(self) -> HealthStatus:
        try:
            response = await self.tms_client.health_check()
            return HealthStatus.HEALTHY if response.status == "ok" else HealthStatus.DEGRADED
        except Exception as e:
            return HealthStatus.UNHEALTHY
    
    async def overall_integration_health(self) -> Dict[str, HealthStatus]:
        return {
            "auth_service": await self.check_auth_service_health(),
            "tenant_management": await self.check_tms_health(),
            "data_consistency": await self.check_data_consistency(),
            "event_processing": await self.check_event_processing()
        }
```

### Distributed Tracing

#### OpenTelemetry Integration
```python
from opentelemetry import trace
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor

# Initialize tracing
tracer = trace.get_tracer(__name__)

class TracedServiceClient:
    """Service client with distributed tracing"""
    
    def __init__(self, base_url: str, service_token: str):
        self.base_url = base_url
        self.service_token = service_token
        # Auto-instrument HTTP client
        HTTPXClientInstrumentor().instrument()
        self.http_client = httpx.AsyncClient()
    
    async def validate_token(self, token: str) -> TokenValidationResult:
        with tracer.start_as_current_span(
            "auth_service.validate_token",
            attributes={
                "service.name": "auth-service",
                "operation": "validate_token"
            }
        ) as span:
            try:
                response = await self.http_client.post(
                    f"{self.base_url}/internal/v1/tokens/validate",
                    json={"token": token[:10] + "..."},  # Don't log full token
                    headers={"Authorization": f"Bearer {self.service_token}"}
                )
                span.set_attribute("http.status_code", response.status_code)
                response.raise_for_status()
                return TokenValidationResult.parse_obj(response.json())
            except Exception as e:
                span.record_exception(e)
                span.set_status(trace.Status(trace.StatusCode.ERROR, str(e)))
                raise
```

## Deployment Configuration

### Service Discovery Configuration

#### Kubernetes Service Discovery
```yaml
# AuthService deployment
apiVersion: v1
kind: Service
metadata:
  name: auth-service
  namespace: codeflow
spec:
  selector:
    app: auth-service
  ports:
  - port: 8000
    targetPort: 8000
    name: http
  - port: 8443  
    targetPort: 8443
    name: https

---
# TMS deployment
apiVersion: v1
kind: Service  
metadata:
  name: tenant-management-service
  namespace: codeflow
spec:
  selector:
    app: tenant-management-service
  ports:
  - port: 8001
    targetPort: 8001
    name: http
  - port: 8444
    targetPort: 8444  
    name: https
```

#### Service Configuration
```yaml
# AuthService configuration
auth-service:
  integration:
    tms:
      base_url: "https://tenant-management-service.codeflow.svc.cluster.local:8444"
      service_token: "${TMS_SERVICE_TOKEN}"
      timeout: 30s
      retries: 3
      circuit_breaker:
        failure_threshold: 5
        recovery_timeout: 60s

# TMS configuration  
tenant-management-service:
  integration:
    auth_service:
      base_url: "https://auth-service.codeflow.svc.cluster.local:8443"
      service_token: "${AUTH_SERVICE_TOKEN}"
      timeout: 30s
      retries: 3
      circuit_breaker:
        failure_threshold: 5
        recovery_timeout: 60s
```

### Environment-Specific Configuration

#### Development Environment
```yaml
# Development - HTTP communication, relaxed security
development:
  auth_service:
    base_url: "http://localhost:8000"
    validate_ssl: false
    timeout: 10s
  
  tenant_management:
    base_url: "http://localhost:8001"  
    validate_ssl: false
    timeout: 10s
```

#### Production Environment
```yaml
# Production - HTTPS, mutual TLS, strict security
production:
  auth_service:
    base_url: "https://auth-service.internal.codeflow.ai"
    tls:
      cert_file: "/etc/tls/client.crt"
      key_file: "/etc/tls/client.key"
      ca_file: "/etc/tls/ca.crt"
    timeout: 30s
    
  tenant_management:
    base_url: "https://tms.internal.codeflow.ai"
    tls:
      cert_file: "/etc/tls/client.crt"
      key_file: "/etc/tls/client.key" 
      ca_file: "/etc/tls/ca.crt"
    timeout: 30s
```

## Testing Strategy

### Integration Testing

#### Service Integration Tests
```python
class TestServiceIntegration:
    """Integration tests for AuthService and TMS"""
    
    async def test_user_creation_flow(self):
        """Test complete user creation and profile setup flow"""
        # 1. Create user in AuthService
        user_data = {
            "email": "test@example.com",
            "password": "SecurePass123!",
            "organization_id": str(self.test_org_id)
        }
        auth_response = await self.auth_client.create_user(user_data)
        assert auth_response.status_code == 201
        user_id = auth_response.json()["user_id"]
        
        # 2. Verify profile created in TMS (via event)
        await asyncio.sleep(1)  # Allow event processing
        profile_response = await self.tms_client.get_user_profile(user_id, self.test_org_id)
        assert profile_response.status_code == 200
        assert profile_response.json()["user_id"] == user_id
        
        # 3. Verify authentication works
        login_response = await self.auth_client.login({
            "email": "test@example.com",
            "password": "SecurePass123!"
        })
        assert login_response.status_code == 200
        token = login_response.json()["access_token"]
        
        # 4. Verify token works with TMS
        profile_with_token = await self.tms_client.get_profile_with_token(token)
        assert profile_with_token.status_code == 200
    
    async def test_organization_creation_flow(self):
        """Test organization creation with proper role assignment"""
        # 1. Create organization in TMS
        org_data = {
            "name": "Test Organization",
            "slug": "test-org-unique",
            "owner_id": str(self.test_user_id)
        }
        tms_response = await self.tms_client.create_organization(org_data)
        assert tms_response.status_code == 201
        org_id = tms_response.json()["organization_id"]
        
        # 2. Verify owner role assigned in AuthService
        await asyncio.sleep(1)  # Allow event processing
        roles_response = await self.auth_client.get_user_roles(self.test_user_id, org_id)
        assert roles_response.status_code == 200
        roles = roles_response.json()["roles"]
        assert any(role["name"] == "owner" for role in roles)
    
    async def test_permission_validation_flow(self):
        """Test permission validation across services"""
        # 1. Assign specific role in AuthService
        role_data = {
            "user_id": str(self.test_user_id),
            "role": "admin",
            "organization_id": str(self.test_org_id)
        }
        auth_response = await self.auth_client.assign_role(role_data)
        assert auth_response.status_code == 200
        
        # 2. Test permission check via TMS
        permission_response = await self.tms_client.check_permission(
            user_id=self.test_user_id,
            org_id=self.test_org_id,
            resource="users",
            action="write"
        )
        assert permission_response.status_code == 200
        assert permission_response.json()["allowed"] is True
```

#### Load Testing
```python
import asyncio
import aiohttp
from asyncio import Semaphore

class LoadTest:
    """Load testing for service integration"""
    
    def __init__(self, concurrent_requests: int = 100):
        self.semaphore = Semaphore(concurrent_requests)
        
    async def test_authentication_load(self):
        """Test authentication load with profile access"""
        async def auth_and_profile_request():
            async with self.semaphore:
                async with aiohttp.ClientSession() as session:
                    # 1. Login
                    login_response = await session.post(
                        "http://localhost:8000/api/v1/auth/login",
                        json={
                            "email": f"user{random.randint(1,1000)}@test.com",
                            "password": "TestPass123!"
                        }
                    )
                    if login_response.status == 200:
                        token = (await login_response.json())["access_token"]
                        
                        # 2. Get profile
                        profile_response = await session.get(
                            "http://localhost:8001/api/v1/profiles/me",
                            headers={"Authorization": f"Bearer {token}"}
                        )
                        return profile_response.status == 200
                    return False
        
        # Run 1000 concurrent auth+profile requests
        tasks = [auth_and_profile_request() for _ in range(1000)]
        results = await asyncio.gather(*tasks)
        success_rate = sum(results) / len(results)
        
        assert success_rate > 0.95  # 95% success rate
```

## Troubleshooting Guide

### Common Integration Issues

#### 1. Token Validation Failures
**Symptoms**: 401 Unauthorized errors when TMS calls AuthService
**Diagnosis**:
```bash
# Check service token configuration
kubectl get secret auth-service-token -o yaml

# Verify service connectivity  
kubectl exec -it tms-pod -- curl -k https://auth-service:8443/health

# Check AuthService logs
kubectl logs auth-service-pod | grep "token validation"
```
**Solutions**:
- Verify service token is correctly configured
- Check certificate expiration for mTLS
- Validate network policies allow service communication

#### 2. Data Synchronization Lag
**Symptoms**: User profiles not appearing in TMS after creation in AuthService
**Diagnosis**:
```bash
# Check event queue status
kubectl exec -it redis-pod -- redis-cli info replication

# Monitor event processing
kubectl logs tms-pod | grep "user_created event"

# Check database consistency
psql -h postgres -c "SELECT count(*) FROM users;" auth_db
psql -h postgres -c "SELECT count(*) FROM user_profiles;" tms_db
```
**Solutions**:
- Restart event processing workers
- Manually trigger data synchronization
- Check event queue capacity and processing rate

#### 3. Circuit Breaker Issues
**Symptoms**: Service calls failing with "Circuit breaker is open"
**Diagnosis**:
```bash
# Check circuit breaker metrics
curl http://localhost:9090/metrics | grep circuit_breaker_state

# Review error logs
kubectl logs tms-pod | grep "circuit breaker"
```
**Solutions**:
- Investigate root cause of service failures
- Adjust circuit breaker thresholds
- Implement proper health checks

## Best Practices

### Development Best Practices

1. **API Versioning**: Always version internal APIs to ensure backward compatibility
2. **Idempotency**: Make integration API calls idempotent to handle retries safely
3. **Timeout Configuration**: Set appropriate timeouts for all service calls
4. **Error Handling**: Implement comprehensive error handling with proper error codes
5. **Testing**: Write integration tests that cover cross-service workflows

### Security Best Practices

1. **Service Authentication**: Use mutual TLS or signed JWT tokens for service-to-service auth
2. **Principle of Least Privilege**: Grant minimal necessary permissions for service operations
3. **Token Rotation**: Implement regular rotation of service authentication tokens
4. **Audit Logging**: Log all service-to-service interactions for security auditing
5. **Input Validation**: Validate all data received from other services

### Operational Best Practices

1. **Monitoring**: Implement comprehensive monitoring of service integration health
2. **Circuit Breakers**: Use circuit breakers to prevent cascade failures
3. **Graceful Degradation**: Implement fallback strategies when services are unavailable
4. **Load Balancing**: Distribute load across multiple service instances
5. **Documentation**: Keep integration documentation up-to-date with API changes

This integration guide provides the foundation for successful coordination between AuthService and Tenant Management Service, ensuring secure, reliable, and scalable multi-tenant operations in the CodeFlow AI platform.