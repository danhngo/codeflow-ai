# Tenant Management Service - System Design

## Architecture Overview

The Tenant Management Service (TMS) is designed as a high-availability, horizontally scalable microservice using a multi-layered architecture with clear separation of concerns. The service implements multi-tenant SaaS patterns for organization management, user profiles, and tenant context resolution, working in coordination with AuthService for authentication and authorization.

## High-Level Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        WEB[Web Dashboard]
        API_CLIENT[API Clients]
        SSO[SSO Providers]
    end

    subgraph "API Gateway Layer"
        LB[Load Balancer]
        GATEWAY[API Gateway]
        RATELIMIT[Rate Limiter]
    end

    subgraph "Application Layer"
        TMS[Tenant Management Service]
        AUTHSVC[AuthService]
        WEBHOOK[Webhook Handler]
    end

    subgraph "Data Layer"
        POSTGRES[(PostgreSQL)]
        REDIS[(Redis Cache)]
        STORAGE[(File Storage)]
    end

    subgraph "External Services"
        BILLING[Billing Service]
        EMAIL[Email Service]
        AUDIT[Audit Service]
    end

    WEB --> GATEWAY
    API_CLIENT --> GATEWAY
    SSO --> AUTHSVC
    GATEWAY --> RATELIMIT
    RATELIMIT --> TMS
    TMS --> AUTHSVC
    TMS --> POSTGRES
    TMS --> REDIS
    TMS --> STORAGE
    TMS --> BILLING
    TMS --> EMAIL
    TMS --> AUDIT
    WEBHOOK --> BILLING
```

## Component Design

### 1. API Layer Components

#### 1.1 REST API Controller
**Purpose**: Handle HTTP requests and responses with proper validation and error handling

```python
@dataclass
class APIController:
    """Main API controller for tenant management operations"""
    
    # Organization Management
    def create_organization(self, request: CreateOrgRequest) -> CreateOrgResponse
    def get_organization(self, org_id: UUID) -> OrganizationResponse  
    def update_organization(self, org_id: UUID, request: UpdateOrgRequest) -> OrganizationResponse
    def delete_organization(self, org_id: UUID) -> DeleteResponse
    def list_organizations(self, user_id: UUID) -> ListOrganizationsResponse
    
    # User Profile Management  
    def get_user_profile(self, user_id: UUID) -> UserProfileResponse
    def update_user_profile(self, user_id: UUID, request: UpdateProfileRequest) -> UserProfileResponse
    def get_organization_members(self, org_id: UUID) -> OrganizationMembersResponse
    def invite_user_to_organization(self, request: InviteUserRequest) -> InviteUserResponse
    def remove_user_from_organization(self, user_id: UUID, org_id: UUID) -> DeleteResponse
    
    # Team Management
    def create_team(self, request: CreateTeamRequest) -> TeamResponse
    def get_team(self, team_id: UUID) -> TeamResponse
    def update_team(self, team_id: UUID, request: UpdateTeamRequest) -> TeamResponse
    def delete_team(self, team_id: UUID) -> DeleteResponse
    def add_team_member(self, team_id: UUID, user_id: UUID, role: str) -> TeamMemberResponse
```

#### 1.2 Middleware Components

```python
class TenantResolutionMiddleware:
    """Resolves tenant context from request headers, subdomains, or JWT tokens"""
    
    def resolve_tenant(self, request: Request) -> TenantContext
    def validate_tenant_access(self, user_id: UUID, org_id: UUID) -> bool
    def inject_tenant_context(self, request: Request) -> Request

class AuthServiceIntegrationMiddleware:
    """Handles integration with AuthService for token validation"""
    
    def validate_jwt_token(self, token: str) -> TokenPayload
    def get_user_permissions(self, user_id: UUID, org_id: UUID) -> List[str]
    def coordinate_user_lifecycle(self, user_event: UserEvent) -> None
    def validate_jwt_token(self, token: str) -> TokenPayload
    def extract_user_context(self, token: str) -> UserContext
    def handle_token_expiry(self, token: str) -> TokenRefreshResponse

class RateLimitingMiddleware:
    """Implements per-tenant and per-user rate limiting"""
    
    def check_rate_limit(self, tenant_id: UUID, endpoint: str) -> bool
    def apply_plan_based_limits(self, org_id: UUID) -> RateLimitConfig
    def track_api_usage(self, org_id: UUID, endpoint: str) -> None
```

### 2. Business Logic Layer

#### 2.1 Organization Service
```python
class OrganizationService:
    """Core business logic for organization management"""
    
    def __init__(self, repo: OrganizationRepository, billing: BillingService):
        self.repo = repo
        self.billing = billing
    
    async def create_organization(self, data: CreateOrgData) -> Organization:
        # Generate unique slug
        slug = await self._generate_unique_slug(data.name)
        
        # Create organization record
        org = Organization(
            id=uuid4(),
            name=data.name,
            slug=slug,
            plan_type=PlanType.STARTER,
            settings=OrganizationSettings()
        )
        
        # Setup database schema for tenant
        await self._setup_tenant_schema(org.id)
        
        # Create default roles and permissions
        await self._setup_default_roles(org.id)
        
        # Setup billing subscription
        await self.billing.create_subscription(org.id, PlanType.STARTER)
        
        return await self.repo.create(org)
    
    async def update_organization(self, org_id: UUID, data: UpdateOrgData) -> Organization:
        org = await self.repo.get_by_id(org_id)
        if not org:
            raise OrganizationNotFoundError(org_id)
            
        org.update(data)
        return await self.repo.update(org)
    
    async def delete_organization(self, org_id: UUID) -> None:
        # Soft delete with data retention
        await self.repo.soft_delete(org_id)
        
        # Cancel billing subscription
        await self.billing.cancel_subscription(org_id)
        
        # Schedule data cleanup job
        await self._schedule_data_cleanup(org_id)
```

#### 2.2 User Service
```python
class UserService:
    """Core business logic for user management"""
    
    def __init__(self, repo: UserRepository, auth: AuthService, email: EmailService):
        self.repo = repo
        self.auth = auth
        self.email = email
    
    async def register_user(self, data: RegisterUserData) -> User:
        # Validate email uniqueness
        if await self.repo.get_by_email(data.email):
            raise UserAlreadyExistsError(data.email)
        
        # Hash password
        password_hash = await self.auth.hash_password(data.password)
        
        # Create user
        user = User(
            id=uuid4(),
            email=data.email,
            password_hash=password_hash,
            organization_id=data.organization_id,
            status=UserStatus.PENDING_VERIFICATION
        )
        
        user = await self.repo.create(user)
        
        # Send verification email
        token = await self.auth.generate_verification_token(user.id)
        await self.email.send_verification_email(user.email, token)
        
        return user
    
    async def invite_user(self, data: InviteUserData) -> Invitation:
        # Check if user already exists
        existing_user = await self.repo.get_by_email(data.email)
        if existing_user and existing_user.organization_id == data.organization_id:
            raise UserAlreadyInOrganizationError(data.email)
        
        # Create invitation
        invitation = Invitation(
            id=uuid4(),
            email=data.email,
            organization_id=data.organization_id,
            role_id=data.role_id,
            invited_by=data.invited_by,
            token=self._generate_invitation_token(),
            expires_at=datetime.utcnow() + timedelta(days=7)
        )
        
        invitation = await self.repo.create_invitation(invitation)
        
        # Send invitation email
        await self.email.send_invitation_email(invitation)
        
        return invitation
```

#### 2.3 Authentication Service
```python
class AuthenticationService:
    """Handles authentication, JWT tokens, and security"""
    
    def __init__(self, user_repo: UserRepository, jwt_service: JWTService):
        self.user_repo = user_repo
        self.jwt_service = jwt_service
    
    async def authenticate_user(self, email: str, password: str) -> AuthResult:
        user = await self.user_repo.get_by_email(email)
        if not user or user.status != UserStatus.ACTIVE:
            raise InvalidCredentialsError()
        
        if not await self._verify_password(password, user.password_hash):
            await self._record_failed_login(user.id)
            raise InvalidCredentialsError()
        
        # Check account lockout
        if await self._is_account_locked(user.id):
            raise AccountLockedError()
        
        # Generate JWT tokens
        access_token = await self.jwt_service.generate_access_token(user)
        refresh_token = await self.jwt_service.generate_refresh_token(user)
        
        # Record successful login
        await self._record_successful_login(user.id)
        
        return AuthResult(
            user=user,
            access_token=access_token,
            refresh_token=refresh_token
        )
    
    async def validate_token(self, token: str) -> TokenPayload:
        try:
            payload = await self.jwt_service.decode_token(token)
            
            # Verify user still exists and is active
            user = await self.user_repo.get_by_id(payload.user_id)
            if not user or user.status != UserStatus.ACTIVE:
                raise InvalidTokenError()
            
            return payload
            
        except JWTError:
            raise InvalidTokenError()
```

#### 2.4 Authorization Service
```python
class AuthorizationService:
    """Handles role-based permissions and access control"""
    
    def __init__(self, role_repo: RoleRepository, permission_repo: PermissionRepository):
        self.role_repo = role_repo
        self.permission_repo = permission_repo
    
    async def check_permission(self, user_id: UUID, resource: str, action: str) -> bool:
        # Get user roles
        roles = await self.role_repo.get_user_roles(user_id)
        
        # Get permissions for roles
        permissions = []
        for role in roles:
            role_permissions = await self.permission_repo.get_role_permissions(role.id)
            permissions.extend(role_permissions)
        
        # Check if any permission matches
        for permission in permissions:
            if permission.matches(resource, action):
                return True
        
        return False
    
    async def assign_role(self, user_id: UUID, role_id: UUID, assigned_by: UUID) -> UserRole:
        # Validate role exists and is assignable
        role = await self.role_repo.get_by_id(role_id)
        if not role or not role.is_assignable:
            raise InvalidRoleError(role_id)
        
        # Create role assignment
        user_role = UserRole(
            user_id=user_id,
            role_id=role_id,
            organization_id=role.organization_id,
            assigned_by=assigned_by,
            assigned_at=datetime.utcnow()
        )
        
        return await self.role_repo.create_user_role(user_role)
```

### 3. Data Access Layer

#### 3.1 Database Schema Design

```sql
-- Organizations table
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    domain VARCHAR(255),
    plan_type VARCHAR(50) DEFAULT 'starter',
    settings JSONB DEFAULT '{}',
    billing_email VARCHAR(255),
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted_at TIMESTAMP NULL
);

-- Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    avatar_url VARCHAR(500),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    status VARCHAR(50) DEFAULT 'pending_verification',
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted_at TIMESTAMP NULL
);

-- Roles table
CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    organization_id UUID REFERENCES organizations(id),
    permissions JSONB DEFAULT '[]',
    is_system_role BOOLEAN DEFAULT FALSE,
    is_assignable BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- User roles junction table
CREATE TABLE user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    role_id UUID NOT NULL REFERENCES roles(id),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    assigned_by UUID REFERENCES users(id),
    assigned_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP NULL,
    UNIQUE(user_id, role_id, organization_id)
);

-- Invitations table
CREATE TABLE invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    role_id UUID NOT NULL REFERENCES roles(id),
    invited_by UUID NOT NULL REFERENCES users(id),
    token VARCHAR(255) UNIQUE NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    expires_at TIMESTAMP NOT NULL,
    accepted_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Subscriptions table
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    plan_id VARCHAR(100) NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    billing_period VARCHAR(20) DEFAULT 'monthly',
    current_period_start TIMESTAMP,
    current_period_end TIMESTAMP,
    trial_end TIMESTAMP NULL,
    stripe_subscription_id VARCHAR(255),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Usage events table
CREATE TABLE usage_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    user_id UUID REFERENCES users(id),
    event_type VARCHAR(100) NOT NULL,
    resource_type VARCHAR(100),
    quantity INTEGER DEFAULT 1,
    metadata JSONB DEFAULT '{}',
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Audit logs table
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id),
    user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(100),
    resource_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Sessions table (for JWT blacklisting)
CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    token_jti VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    revoked_at TIMESTAMP NULL
);

-- Create indexes for performance
CREATE INDEX idx_users_organization_id ON users(organization_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX idx_user_roles_organization_id ON user_roles(organization_id);
CREATE INDEX idx_usage_events_organization_id ON usage_events(organization_id);
CREATE INDEX idx_usage_events_timestamp ON usage_events(timestamp);
CREATE INDEX idx_audit_logs_organization_id ON audit_logs(organization_id);
CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp);
```

#### 3.2 Repository Pattern Implementation

```python
class OrganizationRepository:
    """Data access layer for organization management"""
    
    def __init__(self, db: Database):
        self.db = db
    
    async def create(self, org: Organization) -> Organization:
        query = """
            INSERT INTO organizations (id, name, slug, plan_type, settings)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        """
        row = await self.db.fetchrow(query, org.id, org.name, org.slug, 
                                   org.plan_type.value, org.settings.dict())
        return Organization.from_row(row)
    
    async def get_by_id(self, org_id: UUID) -> Optional[Organization]:
        query = """
            SELECT * FROM organizations 
            WHERE id = $1 AND deleted_at IS NULL
        """
        row = await self.db.fetchrow(query, org_id)
        return Organization.from_row(row) if row else None
    
    async def get_by_slug(self, slug: str) -> Optional[Organization]:
        query = """
            SELECT * FROM organizations 
            WHERE slug = $1 AND deleted_at IS NULL
        """
        row = await self.db.fetchrow(query, slug)
        return Organization.from_row(row) if row else None
    
    async def update(self, org: Organization) -> Organization:
        query = """
            UPDATE organizations 
            SET name = $2, settings = $3, updated_at = NOW()
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING *
        """
        row = await self.db.fetchrow(query, org.id, org.name, org.settings.dict())
        return Organization.from_row(row)
    
    async def soft_delete(self, org_id: UUID) -> None:
        query = """
            UPDATE organizations 
            SET deleted_at = NOW(), updated_at = NOW()
            WHERE id = $1
        """
        await self.db.execute(query, org_id)

class UserRepository:
    """Data access layer for user management"""
    
    def __init__(self, db: Database):
        self.db = db
    
    async def create(self, user: User) -> User:
        query = """
            INSERT INTO users (id, email, password_hash, first_name, last_name, 
                             organization_id, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        """
        row = await self.db.fetchrow(query, user.id, user.email, user.password_hash,
                                   user.first_name, user.last_name, 
                                   user.organization_id, user.status.value)
        return User.from_row(row)
    
    async def get_by_email(self, email: str) -> Optional[User]:
        query = """
            SELECT * FROM users 
            WHERE email = $1 AND deleted_at IS NULL
        """
        row = await self.db.fetchrow(query, email)
        return User.from_row(row) if row else None
    
    async def get_organization_users(self, org_id: UUID) -> List[User]:
        query = """
            SELECT * FROM users 
            WHERE organization_id = $1 AND deleted_at IS NULL
            ORDER BY created_at DESC
        """
        rows = await self.db.fetch(query, org_id)
        return [User.from_row(row) for row in rows]
```

### 4. Integration Layer

#### 4.1 Billing Service Integration
```python
class BillingServiceClient:
    """Integration with external billing service (Stripe)"""
    
    def __init__(self, stripe_client: StripeClient):
        self.stripe = stripe_client
    
    async def create_subscription(self, org_id: UUID, plan_type: PlanType) -> Subscription:
        # Create Stripe customer
        customer = await self.stripe.create_customer(
            metadata={"organization_id": str(org_id)}
        )
        
        # Create subscription
        subscription = await self.stripe.create_subscription(
            customer=customer.id,
            items=[{"price": self._get_price_id(plan_type)}]
        )
        
        return Subscription(
            organization_id=org_id,
            plan_id=plan_type.value,
            stripe_subscription_id=subscription.id,
            status=subscription.status
        )
    
    async def handle_webhook(self, event: StripeEvent) -> None:
        if event.type == "customer.subscription.updated":
            await self._handle_subscription_updated(event.data.object)
        elif event.type == "customer.subscription.deleted":
            await self._handle_subscription_cancelled(event.data.object)
```

#### 4.2 Email Service Integration
```python
class EmailServiceClient:
    """Integration with email service provider"""
    
    def __init__(self, email_provider: EmailProvider):
        self.provider = email_provider
    
    async def send_verification_email(self, email: str, token: str) -> None:
        template = EmailTemplate.USER_VERIFICATION
        variables = {
            "verification_url": f"{self.base_url}/verify-email?token={token}",
            "support_email": self.support_email
        }
        
        await self.provider.send_email(
            to=email,
            template=template,
            variables=variables
        )
    
    async def send_invitation_email(self, invitation: Invitation) -> None:
        template = EmailTemplate.USER_INVITATION
        variables = {
            "invitation_url": f"{self.base_url}/accept-invitation?token={invitation.token}",
            "organization_name": invitation.organization.name,
            "role_name": invitation.role.name
        }
        
        await self.provider.send_email(
            to=invitation.email,
            template=template,
            variables=variables
        )
```

## Security Architecture

### 1. Authentication Flow
```mermaid
sequenceDiagram
    participant Client
    participant TMS
    participant AuthService
    participant Database
    
    Client->>TMS: POST /auth/login
    TMS->>Database: Validate credentials
    Database-->>TMS: User data
    TMS->>AuthService: Generate JWT tokens
    AuthService-->>TMS: Access & Refresh tokens
    TMS-->>Client: Authentication response
    
    Client->>TMS: API request with JWT
    TMS->>AuthService: Validate JWT
    AuthService-->>TMS: Token payload
    TMS->>Database: Execute request with tenant context
    Database-->>TMS: Response data
    TMS-->>Client: API response
```

### 2. Multi-Tenant Data Isolation
```python
class TenantAwareQuery:
    """Ensures all database queries are tenant-scoped"""
    
    def __init__(self, tenant_context: TenantContext):
        self.tenant_context = tenant_context
    
    def build_query(self, base_query: str, params: Dict) -> Tuple[str, Dict]:
        # Automatically inject tenant filtering
        if "WHERE" in base_query:
            tenant_query = base_query.replace(
                "WHERE", 
                f"WHERE organization_id = ${len(params) + 1} AND"
            )
        else:
            tenant_query = f"{base_query} WHERE organization_id = ${len(params) + 1}"
        
        params["organization_id"] = self.tenant_context.organization_id
        return tenant_query, params
```

## Deployment Architecture

### 1. Container Configuration
```dockerfile
# Dockerfile for Tenant Management Service
FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini .

# Set environment variables
ENV PYTHONPATH=/app/src
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Run application
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 2. Kubernetes Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: tenant-management-service
  namespace: codeflow
spec:
  replicas: 3
  selector:
    matchLabels:
      app: tenant-management-service
  template:
    metadata:
      labels:
        app: tenant-management-service
    spec:
      containers:
      - name: tms
        image: codeflow/tenant-management-service:latest
        ports:
        - containerPort: 8000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: database-credentials
              key: url
        - name: JWT_SECRET
          valueFrom:
            secretKeyRef:
              name: jwt-secrets
              key: secret
        resources:
          requests:
            cpu: 100m
            memory: 256Mi
          limits:
            cpu: 500m
            memory: 512Mi
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 10
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 8000
          initialDelaySeconds: 5
          periodSeconds: 10
```

## Monitoring and Observability

### 1. Metrics Collection
```python
from prometheus_client import Counter, Histogram, Gauge

# Business metrics
user_registrations = Counter('tms_user_registrations_total', 'Total user registrations', ['organization_id'])
user_logins = Counter('tms_user_logins_total', 'Total user logins', ['organization_id'])
organization_created = Counter('tms_organizations_created_total', 'Total organizations created')

# Technical metrics
request_duration = Histogram('tms_request_duration_seconds', 'Request duration', ['endpoint', 'method'])
active_sessions = Gauge('tms_active_sessions', 'Active user sessions', ['organization_id'])
database_connections = Gauge('tms_database_connections', 'Database connection pool')

# Error metrics
api_errors = Counter('tms_api_errors_total', 'API errors', ['endpoint', 'status_code'])
authentication_failures = Counter('tms_auth_failures_total', 'Authentication failures', ['reason'])
```

### 2. Structured Logging
```python
import structlog

logger = structlog.get_logger()

# Log user registration
logger.info(
    "user_registered",
    user_id=user.id,
    organization_id=user.organization_id,
    email=user.email,
    registration_source="web"
)

# Log authentication events
logger.info(
    "user_authenticated",
    user_id=user.id,
    organization_id=user.organization_id,
    ip_address=request.client.host,
    user_agent=request.headers.get("User-Agent")
)
```

This comprehensive system design provides a robust foundation for implementing a scalable, secure, and maintainable Tenant Management Service that will serve as the backbone of the CodeFlow AI SaaS platform.