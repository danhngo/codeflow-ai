# Authentication & Authorization Service - System Design

## Architecture Overview

The Authentication & Authorization Service (AuthService) is designed as a high-performance, security-focused microservice that provides centralized identity and access management for the CodeFlow AI platform. It implements a layered architecture with emphasis on security, scalability, and multi-tenant isolation.

## High-Level Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        WEB[Web Dashboard]
        API_CLIENTS[API Clients]
        MOBILE[Mobile Apps]
        SERVICES[Internal Services]
    end

    subgraph "Security Gateway"
        WAF[Web Application Firewall]
        LB[Load Balancer]
        RATELIMIT[Rate Limiter]
    end

    subgraph "AuthService Layer"
        API_GATEWAY[API Gateway]
        AUTH_API[Auth API Layer]
        
        subgraph "Core Services"
            AUTH_SVC[Authentication Service]
            AUTHZ_SVC[Authorization Service]
            USER_SVC[User Management Service]
            MFA_SVC[MFA Service]
            SSO_SVC[SSO Service]
        end
        
        subgraph "Security Services"
            JWT_SVC[JWT Service]
            CRYPTO_SVC[Cryptography Service]
            AUDIT_SVC[Audit Service]
            THREAT_SVC[Threat Detection]
        end
    end

    subgraph "Data Layer"
        POSTGRES[(PostgreSQL)]
        REDIS[(Redis Cache)]
        VAULT[(HashiCorp Vault)]
    end

    subgraph "External Services"
        IDP[Identity Providers]
        EMAIL[Email Service]
        SMS[SMS Gateway]
        BREACH_DB[Breach Database]
    end

    WEB --> WAF
    API_CLIENTS --> WAF
    MOBILE --> WAF
    SERVICES --> API_GATEWAY
    
    WAF --> LB
    LB --> RATELIMIT
    RATELIMIT --> API_GATEWAY
    
    API_GATEWAY --> AUTH_API
    AUTH_API --> AUTH_SVC
    AUTH_API --> AUTHZ_SVC
    AUTH_API --> USER_SVC
    
    AUTH_SVC --> JWT_SVC
    AUTH_SVC --> MFA_SVC
    AUTH_SVC --> SSO_SVC
    AUTHZ_SVC --> CRYPTO_SVC
    USER_SVC --> AUDIT_SVC
    
    AUTH_SVC --> POSTGRES
    AUTHZ_SVC --> REDIS
    JWT_SVC --> VAULT
    AUDIT_SVC --> POSTGRES
    
    SSO_SVC --> IDP
    USER_SVC --> EMAIL
    MFA_SVC --> SMS
    CRYPTO_SVC --> BREACH_DB
```

## Component Design

### 1. API Layer Components

#### 1.1 Authentication API Controller
**Purpose**: Handle all authentication-related HTTP requests with comprehensive security validation

```python
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from typing import Optional
import structlog

logger = structlog.get_logger()
security = HTTPBearer()

class AuthController:
    """Main authentication API controller"""
    
    def __init__(self, auth_service: AuthenticationService, 
                 mfa_service: MFAService, audit_service: AuditService):
        self.auth_service = auth_service
        self.mfa_service = mfa_service
        self.audit_service = audit_service
    
    async def login(self, request: LoginRequest, client_request: Request) -> LoginResponse:
        """Handle user login with comprehensive security checks"""
        
        # Extract client context
        client_context = ClientContext(
            ip_address=client_request.client.host,
            user_agent=client_request.headers.get("User-Agent"),
            device_fingerprint=client_request.headers.get("X-Device-Fingerprint")
        )
        
        try:
            # Pre-authentication security checks
            await self._perform_security_checks(request.email, client_context)
            
            # Authenticate user
            auth_result = await self.auth_service.authenticate_user(
                email=request.email,
                password=request.password,
                client_context=client_context
            )
            
            # Check MFA requirements
            if auth_result.requires_mfa:
                return LoginResponse(
                    status="mfa_required",
                    mfa_token=auth_result.mfa_token,
                    available_methods=auth_result.mfa_methods
                )
            
            # Generate JWT tokens
            tokens = await self.auth_service.generate_tokens(auth_result.user)
            
            # Log successful authentication
            await self.audit_service.log_event(
                event_type="user_login_success",
                user_id=auth_result.user.id,
                organization_id=auth_result.user.organization_id,
                client_context=client_context
            )
            
            return LoginResponse(
                status="success",
                access_token=tokens.access_token,
                refresh_token=tokens.refresh_token,
                expires_in=tokens.expires_in,
                user=UserResponse.from_user(auth_result.user)
            )
            
        except AuthenticationError as e:
            # Log failed authentication
            await self.audit_service.log_event(
                event_type="user_login_failed",
                details={"email": request.email, "reason": str(e)},
                client_context=client_context
            )
            raise HTTPException(status_code=401, detail="Invalid credentials")
    
    async def verify_mfa(self, request: VerifyMFARequest) -> LoginResponse:
        """Verify MFA and complete authentication"""
        
        try:
            # Verify MFA token
            mfa_result = await self.mfa_service.verify_mfa(
                mfa_token=request.mfa_token,
                verification_code=request.code,
                method=request.method
            )
            
            if not mfa_result.success:
                raise HTTPException(status_code=401, detail="Invalid MFA code")
            
            # Generate JWT tokens
            tokens = await self.auth_service.generate_tokens(mfa_result.user)
            
            return LoginResponse(
                status="success",
                access_token=tokens.access_token,
                refresh_token=tokens.refresh_token,
                expires_in=tokens.expires_in,
                user=UserResponse.from_user(mfa_result.user)
            )
            
        except MFAError as e:
            logger.error("MFA verification failed", error=str(e))
            raise HTTPException(status_code=401, detail="MFA verification failed")
    
    async def refresh_token(self, request: RefreshTokenRequest) -> TokenResponse:
        """Refresh JWT access token"""
        
        try:
            tokens = await self.auth_service.refresh_tokens(request.refresh_token)
            return TokenResponse(
                access_token=tokens.access_token,
                refresh_token=tokens.refresh_token,
                expires_in=tokens.expires_in
            )
        except TokenError as e:
            raise HTTPException(status_code=401, detail="Invalid refresh token")
    
    async def logout(self, credentials: HTTPAuthorizationCredentials = Depends(security)) -> LogoutResponse:
        """Handle user logout and token revocation"""
        
        try:
            # Revoke tokens
            await self.auth_service.revoke_token(credentials.credentials)
            
            return LogoutResponse(status="success", message="Logged out successfully")
            
        except TokenError as e:
            raise HTTPException(status_code=401, detail="Invalid token")
```

#### 1.2 Authorization API Controller
```python
class AuthorizationController:
    """Handle authorization and permission management"""
    
    def __init__(self, authz_service: AuthorizationService, 
                 role_service: RoleService):
        self.authz_service = authz_service
        self.role_service = role_service
    
    async def check_permission(self, request: CheckPermissionRequest) -> PermissionResponse:
        """Check if user has specific permission"""
        
        has_permission = await self.authz_service.check_permission(
            user_id=request.user_id,
            organization_id=request.organization_id,
            resource=request.resource,
            action=request.action,
            context=request.context
        )
        
        return PermissionResponse(
            allowed=has_permission,
            reason=self.authz_service.last_decision_reason
        )
    
    async def get_user_permissions(self, user_id: UUID, 
                                 organization_id: UUID) -> UserPermissionsResponse:
        """Get all permissions for a user"""
        
        permissions = await self.authz_service.get_user_permissions(
            user_id=user_id,
            organization_id=organization_id
        )
        
        return UserPermissionsResponse(
            user_id=user_id,
            organization_id=organization_id,
            permissions=permissions,
            roles=await self.role_service.get_user_roles(user_id, organization_id)
        )
    
    async def assign_role(self, request: AssignRoleRequest) -> RoleAssignmentResponse:
        """Assign role to user"""
        
        assignment = await self.role_service.assign_role(
            user_id=request.user_id,
            role_id=request.role_id,
            organization_id=request.organization_id,
            assigned_by=request.assigned_by,
            expires_at=request.expires_at
        )
        
        return RoleAssignmentResponse(
            assignment_id=assignment.id,
            status="success",
            expires_at=assignment.expires_at
        )
```

### 2. Business Logic Layer

#### 2.1 Authentication Service
```python
class AuthenticationService:
    """Core authentication business logic"""
    
    def __init__(self, user_repo: UserRepository, 
                 password_service: PasswordService,
                 jwt_service: JWTService,
                 mfa_service: MFAService,
                 threat_detector: ThreatDetectionService):
        self.user_repo = user_repo
        self.password_service = password_service
        self.jwt_service = jwt_service
        self.mfa_service = mfa_service
        self.threat_detector = threat_detector
    
    async def authenticate_user(self, email: str, password: str, 
                              client_context: ClientContext) -> AuthResult:
        """Authenticate user with comprehensive security checks"""
        
        # Get user by email
        user = await self.user_repo.get_by_email(email)
        if not user:
            # Prevent user enumeration
            await self.password_service.hash_password("dummy_password")
            raise InvalidCredentialsError("Invalid email or password")
        
        # Check account status
        if user.status != UserStatus.ACTIVE:
            raise AccountInactiveError(f"Account status: {user.status}")
        
        # Check account lockout
        if await self._is_account_locked(user.id):
            raise AccountLockedError("Account is temporarily locked")
        
        # Verify password
        if not await self.password_service.verify_password(password, user.password_hash):
            await self._record_failed_login(user.id, client_context)
            raise InvalidCredentialsError("Invalid email or password")
        
        # Risk assessment
        risk_score = await self.threat_detector.assess_login_risk(user, client_context)
        
        # Check MFA requirements
        requires_mfa = await self._requires_mfa(user, risk_score)
        
        if requires_mfa:
            mfa_token = await self.mfa_service.create_mfa_challenge(user.id)
            available_methods = await self.mfa_service.get_user_mfa_methods(user.id)
            
            return AuthResult(
                user=user,
                requires_mfa=True,
                mfa_token=mfa_token,
                mfa_methods=available_methods
            )
        
        # Record successful login
        await self._record_successful_login(user.id, client_context)
        
        return AuthResult(user=user, requires_mfa=False)
    
    async def generate_tokens(self, user: User) -> TokenPair:
        """Generate JWT access and refresh tokens"""
        
        # Create token payload
        payload = TokenPayload(
            user_id=user.id,
            organization_id=user.organization_id,
            email=user.email,
            roles=await self._get_user_roles(user.id, user.organization_id)
        )
        
        # Generate tokens
        access_token = await self.jwt_service.create_access_token(payload)
        refresh_token = await self.jwt_service.create_refresh_token(payload)
        
        # Store refresh token
        await self.user_repo.store_refresh_token(
            user_id=user.id,
            token_jti=refresh_token.jti,
            expires_at=refresh_token.expires_at
        )
        
        return TokenPair(
            access_token=access_token.token,
            refresh_token=refresh_token.token,
            expires_in=access_token.expires_in
        )
    
    async def validate_token(self, token: str) -> TokenPayload:
        """Validate JWT token and return payload"""
        
        try:
            # Decode and validate token
            payload = await self.jwt_service.decode_token(token)
            
            # Check if token is blacklisted
            if await self.jwt_service.is_token_blacklisted(payload.jti):
                raise InvalidTokenError("Token has been revoked")
            
            # Verify user still exists and is active
            user = await self.user_repo.get_by_id(payload.user_id)
            if not user or user.status != UserStatus.ACTIVE:
                raise InvalidTokenError("User account is inactive")
            
            return payload
            
        except JWTDecodeError as e:
            raise InvalidTokenError(f"Invalid token: {str(e)}")
    
    async def refresh_tokens(self, refresh_token: str) -> TokenPair:
        """Refresh access token using refresh token"""
        
        try:
            # Validate refresh token
            payload = await self.jwt_service.decode_refresh_token(refresh_token)
            
            # Check if refresh token exists and is valid
            if not await self.user_repo.is_refresh_token_valid(
                user_id=payload.user_id,
                token_jti=payload.jti
            ):
                raise InvalidTokenError("Refresh token is invalid or expired")
            
            # Get current user data
            user = await self.user_repo.get_by_id(payload.user_id)
            if not user or user.status != UserStatus.ACTIVE:
                raise InvalidTokenError("User account is inactive")
            
            # Generate new tokens
            return await self.generate_tokens(user)
            
        except JWTDecodeError as e:
            raise InvalidTokenError(f"Invalid refresh token: {str(e)}")
    
    async def revoke_token(self, token: str) -> None:
        """Revoke (blacklist) a JWT token"""
        
        try:
            payload = await self.jwt_service.decode_token(token, verify_expiry=False)
            
            # Add token to blacklist
            await self.jwt_service.blacklist_token(
                jti=payload.jti,
                expires_at=payload.exp
            )
            
            # Remove refresh token if this is a refresh token
            if payload.type == "refresh":
                await self.user_repo.remove_refresh_token(
                    user_id=payload.user_id,
                    token_jti=payload.jti
                )
                
        except JWTDecodeError:
            # Token is already invalid, no need to blacklist
            pass
```

#### 2.2 Authorization Service
```python
class AuthorizationService:
    """Core authorization and RBAC business logic"""
    
    def __init__(self, role_repo: RoleRepository, 
                 permission_repo: PermissionRepository,
                 cache_service: CacheService):
        self.role_repo = role_repo
        self.permission_repo = permission_repo
        self.cache_service = cache_service
        self.last_decision_reason = None
    
    async def check_permission(self, user_id: UUID, organization_id: UUID,
                             resource: str, action: str, 
                             context: Optional[Dict] = None) -> bool:
        """Check if user has permission for specific resource and action"""
        
        # Create cache key
        cache_key = f"permission:{user_id}:{organization_id}:{resource}:{action}"
        
        # Try cache first
        cached_result = await self.cache_service.get(cache_key)
        if cached_result is not None:
            return cached_result
        
        # Get user permissions
        permissions = await self._get_user_permissions(user_id, organization_id)
        
        # Check permissions
        for permission in permissions:
            if self._permission_matches(permission, resource, action, context):
                self.last_decision_reason = f"Granted by permission: {permission.name}"
                # Cache positive result for 5 minutes
                await self.cache_service.set(cache_key, True, ttl=300)
                return True
        
        self.last_decision_reason = f"No matching permission for {resource}:{action}"
        # Cache negative result for 1 minute (shorter TTL)
        await self.cache_service.set(cache_key, False, ttl=60)
        return False
    
    async def get_user_permissions(self, user_id: UUID, 
                                 organization_id: UUID) -> List[Permission]:
        """Get all effective permissions for a user"""
        
        # Get user roles
        roles = await self.role_repo.get_user_roles(user_id, organization_id)
        
        # Collect permissions from all roles
        all_permissions = []
        for role in roles:
            role_permissions = await self.permission_repo.get_role_permissions(role.id)
            all_permissions.extend(role_permissions)
        
        # Remove duplicates and return
        unique_permissions = {p.id: p for p in all_permissions}
        return list(unique_permissions.values())
    
    async def assign_role(self, user_id: UUID, role_id: UUID, 
                         organization_id: UUID, assigned_by: UUID,
                         expires_at: Optional[datetime] = None) -> RoleAssignment:
        """Assign role to user with proper validation"""
        
        # Validate role exists and is assignable
        role = await self.role_repo.get_by_id(role_id)
        if not role:
            raise RoleNotFoundError(f"Role not found: {role_id}")
        
        if not role.is_assignable:
            raise RoleNotAssignableError(f"Role cannot be assigned: {role.name}")
        
        # Check if role belongs to organization (or is system role)
        if role.organization_id and role.organization_id != organization_id:
            raise UnauthorizedError("Cannot assign role from different organization")
        
        # Create role assignment
        assignment = RoleAssignment(
            user_id=user_id,
            role_id=role_id,
            organization_id=organization_id,
            assigned_by=assigned_by,
            assigned_at=datetime.utcnow(),
            expires_at=expires_at
        )
        
        # Save assignment
        assignment = await self.role_repo.create_assignment(assignment)
        
        # Clear user permission cache
        await self._clear_user_permission_cache(user_id, organization_id)
        
        return assignment
    
    async def revoke_role(self, user_id: UUID, role_id: UUID, 
                         organization_id: UUID) -> None:
        """Revoke role from user"""
        
        await self.role_repo.remove_assignment(user_id, role_id, organization_id)
        
        # Clear user permission cache
        await self._clear_user_permission_cache(user_id, organization_id)
    
    def _permission_matches(self, permission: Permission, resource: str, 
                          action: str, context: Optional[Dict] = None) -> bool:
        """Check if permission matches the requested resource and action"""
        
        # Resource matching (supports wildcards)
        if not self._resource_matches(permission.resource, resource):
            return False
        
        # Action matching (supports wildcards)
        if not self._action_matches(permission.action, action):
            return False
        
        # Context-based matching (if permission has conditions)
        if permission.conditions and context:
            return self._evaluate_conditions(permission.conditions, context)
        
        return True
    
    def _resource_matches(self, permission_resource: str, requested_resource: str) -> bool:
        """Check if permission resource matches requested resource"""
        
        # Exact match
        if permission_resource == requested_resource:
            return True
        
        # Wildcard match
        if permission_resource == "*":
            return True
        
        # Prefix wildcard (e.g., "workflows.*" matches "workflows.execute")
        if permission_resource.endswith("*"):
            prefix = permission_resource[:-1]
            return requested_resource.startswith(prefix)
        
        return False
```

#### 2.3 Multi-Factor Authentication Service
```python
class MFAService:
    """Multi-factor authentication service"""
    
    def __init__(self, mfa_repo: MFARepository, 
                 sms_service: SMSService,
                 email_service: EmailService,
                 crypto_service: CryptographyService):
        self.mfa_repo = mfa_repo
        self.sms_service = sms_service
        self.email_service = email_service
        self.crypto_service = crypto_service
    
    async def setup_totp(self, user_id: UUID, device_name: str) -> TOTPSetupResponse:
        """Set up TOTP MFA device for user"""
        
        # Generate TOTP secret
        secret = self.crypto_service.generate_totp_secret()
        
        # Create MFA device record
        device = MFADevice(
            user_id=user_id,
            type=MFAType.TOTP,
            name=device_name,
            secret=secret,
            status=MFAStatus.PENDING
        )
        
        device = await self.mfa_repo.create_device(device)
        
        # Generate QR code for setup
        qr_code = self.crypto_service.generate_totp_qr_code(
            secret=secret,
            user_email=await self._get_user_email(user_id),
            issuer="CodeFlow AI"
        )
        
        return TOTPSetupResponse(
            device_id=device.id,
            secret=secret,
            qr_code=qr_code,
            manual_entry_key=secret
        )
    
    async def verify_totp_setup(self, device_id: UUID, code: str) -> bool:
        """Verify TOTP setup with provided code"""
        
        device = await self.mfa_repo.get_device(device_id)
        if not device or device.type != MFAType.TOTP:
            return False
        
        # Verify TOTP code
        if self.crypto_service.verify_totp_code(device.secret, code):
            # Mark device as verified
            await self.mfa_repo.update_device_status(device_id, MFAStatus.ACTIVE)
            return True
        
        return False
    
    async def create_mfa_challenge(self, user_id: UUID) -> str:
        """Create MFA challenge for authentication"""
        
        # Generate challenge token
        challenge_token = self.crypto_service.generate_secure_token()
        
        # Store challenge
        await self.mfa_repo.create_challenge(
            user_id=user_id,
            token=challenge_token,
            expires_at=datetime.utcnow() + timedelta(minutes=10)
        )
        
        return challenge_token
    
    async def verify_mfa(self, mfa_token: str, verification_code: str, 
                        method: MFAMethod) -> MFAVerificationResult:
        """Verify MFA challenge"""
        
        # Get challenge
        challenge = await self.mfa_repo.get_challenge_by_token(mfa_token)
        if not challenge or challenge.expires_at < datetime.utcnow():
            return MFAVerificationResult(success=False, reason="Invalid or expired challenge")
        
        # Get user's MFA devices
        devices = await self.mfa_repo.get_user_devices(challenge.user_id, method)
        
        for device in devices:
            if await self._verify_device_code(device, verification_code):
                # Mark challenge as used
                await self.mfa_repo.mark_challenge_used(challenge.id)
                
                # Update device last used
                await self.mfa_repo.update_device_last_used(device.id)
                
                # Get user for result
                user = await self._get_user(challenge.user_id)
                
                return MFAVerificationResult(
                    success=True,
                    user=user,
                    device_id=device.id
                )
        
        return MFAVerificationResult(success=False, reason="Invalid verification code")
```

### 3. Data Access Layer

#### 3.1 Database Schema Design

```sql
-- Core Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    organization_id UUID NOT NULL,
    status VARCHAR(50) DEFAULT 'pending_verification',
    email_verified_at TIMESTAMP NULL,
    last_login_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted_at TIMESTAMP NULL
);

-- Password management
CREATE TABLE password_resets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE password_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- JWT Token management
CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    token_jti VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    revoked_at TIMESTAMP NULL
);

CREATE TABLE token_blacklist (
    jti VARCHAR(255) PRIMARY KEY,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Authentication events
CREATE TABLE login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255),
    user_id UUID REFERENCES users(id),
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(255),
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    session_id VARCHAR(255) UNIQUE NOT NULL,
    ip_address INET,
    user_agent TEXT,
    device_fingerprint VARCHAR(255),
    created_at TIMESTAMP DEFAULT NOW(),
    last_accessed_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,
    terminated_at TIMESTAMP NULL
);

-- Multi-Factor Authentication
CREATE TABLE mfa_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    type VARCHAR(50) NOT NULL, -- 'totp', 'sms', 'email', 'hardware_key'
    name VARCHAR(100) NOT NULL,
    secret VARCHAR(255), -- For TOTP
    phone_number VARCHAR(20), -- For SMS
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'active', 'disabled'
    created_at TIMESTAMP DEFAULT NOW(),
    verified_at TIMESTAMP NULL,
    last_used_at TIMESTAMP NULL
);

CREATE TABLE mfa_backup_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    code_hash VARCHAR(255) NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE mfa_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Role-Based Access Control
CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    organization_id UUID, -- NULL for system roles
    permissions JSONB DEFAULT '[]',
    is_system_role BOOLEAN DEFAULT FALSE,
    is_assignable BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(name, organization_id)
);

CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    resource VARCHAR(100) NOT NULL,
    action VARCHAR(100) NOT NULL,
    description TEXT,
    conditions JSONB DEFAULT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id),
    permission_id UUID NOT NULL REFERENCES permissions(id),
    granted_at TIMESTAMP DEFAULT NOW(),
    granted_by UUID REFERENCES users(id),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    role_id UUID NOT NULL REFERENCES roles(id),
    organization_id UUID NOT NULL,
    assigned_by UUID REFERENCES users(id),
    assigned_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP NULL,
    revoked_at TIMESTAMP NULL,
    UNIQUE(user_id, role_id, organization_id)
);

-- SSO Integration
CREATE TABLE sso_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'saml', 'oauth', 'oidc'
    name VARCHAR(100) NOT NULL,
    config JSONB NOT NULL,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE sso_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    provider_id UUID NOT NULL REFERENCES sso_providers(id),
    external_id VARCHAR(255) NOT NULL,
    attributes JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(provider_id, external_id)
);

-- API Security
CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    organization_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    key_hash VARCHAR(255) UNIQUE NOT NULL,
    scopes JSONB DEFAULT '[]',
    last_used_at TIMESTAMP NULL,
    expires_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    revoked_at TIMESTAMP NULL
);

CREATE TABLE rate_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier VARCHAR(255) NOT NULL, -- user_id, org_id, ip_address, api_key_id
    identifier_type VARCHAR(50) NOT NULL, -- 'user', 'org', 'ip', 'api_key'
    endpoint VARCHAR(255) NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    window_start TIMESTAMP NOT NULL,
    window_end TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Security Events & Audit
CREATE TABLE security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    organization_id UUID,
    event_type VARCHAR(100) NOT NULL,
    severity VARCHAR(20) DEFAULT 'info', -- 'info', 'warning', 'error', 'critical'
    ip_address INET,
    user_agent TEXT,
    details JSONB DEFAULT '{}',
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    organization_id UUID,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(100),
    resource_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_organization_id ON users(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_refresh_tokens_jti ON refresh_tokens(token_jti);
CREATE INDEX idx_token_blacklist_expires_at ON token_blacklist(expires_at);
CREATE INDEX idx_login_attempts_email_timestamp ON login_attempts(email, timestamp);
CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id) WHERE terminated_at IS NULL;
CREATE INDEX idx_mfa_devices_user_id ON mfa_devices(user_id) WHERE status = 'active';
CREATE INDEX idx_user_roles_user_id ON user_roles(user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_user_roles_organization_id ON user_roles(organization_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_security_events_user_id_timestamp ON security_events(user_id, timestamp);
CREATE INDEX idx_audit_logs_organization_id_timestamp ON audit_logs(organization_id, timestamp);
CREATE INDEX idx_rate_limits_identifier_endpoint ON rate_limits(identifier, endpoint);
```

#### 3.2 Repository Implementation
```python
class UserRepository:
    """Data access layer for user management"""
    
    def __init__(self, db: Database):
        self.db = db
    
    async def create_user(self, user: User) -> User:
        query = """
            INSERT INTO users (id, email, password_hash, first_name, last_name, 
                             organization_id, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        """
        row = await self.db.fetchrow(
            query, user.id, user.email, user.password_hash,
            user.first_name, user.last_name, user.organization_id, user.status.value
        )
        return User.from_row(row)
    
    async def get_by_email(self, email: str) -> Optional[User]:
        query = """
            SELECT * FROM users 
            WHERE email = $1 AND deleted_at IS NULL
        """
        row = await self.db.fetchrow(query, email)
        return User.from_row(row) if row else None
    
    async def get_by_id(self, user_id: UUID) -> Optional[User]:
        query = """
            SELECT * FROM users 
            WHERE id = $1 AND deleted_at IS NULL
        """
        row = await self.db.fetchrow(query, user_id)
        return User.from_row(row) if row else None
    
    async def update_last_login(self, user_id: UUID) -> None:
        query = """
            UPDATE users 
            SET last_login_at = NOW(), updated_at = NOW()
            WHERE id = $1
        """
        await self.db.execute(query, user_id)
    
    async def store_refresh_token(self, user_id: UUID, token_jti: str, 
                                expires_at: datetime) -> None:
        query = """
            INSERT INTO refresh_tokens (user_id, token_jti, expires_at)
            VALUES ($1, $2, $3)
        """
        await self.db.execute(query, user_id, token_jti, expires_at)
    
    async def is_refresh_token_valid(self, user_id: UUID, token_jti: str) -> bool:
        query = """
            SELECT EXISTS(
                SELECT 1 FROM refresh_tokens 
                WHERE user_id = $1 AND token_jti = $2 
                AND expires_at > NOW() AND revoked_at IS NULL
            )
        """
        result = await self.db.fetchval(query, user_id, token_jti)
        return result
    
    async def revoke_refresh_token(self, token_jti: str) -> None:
        query = """
            UPDATE refresh_tokens 
            SET revoked_at = NOW()
            WHERE token_jti = $1
        """
        await self.db.execute(query, token_jti)
    
    async def record_login_attempt(self, email: str, user_id: Optional[UUID],
                                 ip_address: str, user_agent: str,
                                 success: bool, failure_reason: Optional[str] = None) -> None:
        query = """
            INSERT INTO login_attempts (email, user_id, ip_address, user_agent, 
                                      success, failure_reason)
            VALUES ($1, $2, $3, $4, $5, $6)
        """
        await self.db.execute(
            query, email, user_id, ip_address, user_agent, success, failure_reason
        )
    
    async def get_failed_login_count(self, email: str, since: datetime) -> int:
        query = """
            SELECT COUNT(*) FROM login_attempts
            WHERE email = $1 AND success = FALSE AND timestamp > $2
        """
        return await self.db.fetchval(query, email, since)
```

### 4. Security Components

#### 4.1 JWT Service
```python
class JWTService:
    """JWT token generation and validation service"""
    
    def __init__(self, private_key: str, public_key: str, issuer: str):
        self.private_key = private_key
        self.public_key = public_key
        self.issuer = issuer
        self.algorithm = "RS256"
    
    async def create_access_token(self, payload: TokenPayload) -> JWTToken:
        """Create JWT access token"""
        
        jti = str(uuid4())
        now = datetime.utcnow()
        expires_at = now + timedelta(minutes=15)  # Short-lived
        
        claims = {
            "iss": self.issuer,
            "sub": str(payload.user_id),
            "aud": "codeflow-api",
            "iat": now.timestamp(),
            "exp": expires_at.timestamp(),
            "jti": jti,
            "type": "access",
            "organization_id": str(payload.organization_id),
            "email": payload.email,
            "roles": [str(role.id) for role in payload.roles]
        }
        
        token = jwt.encode(claims, self.private_key, algorithm=self.algorithm)
        
        return JWTToken(
            token=token,
            jti=jti,
            expires_at=expires_at,
            expires_in=900  # 15 minutes
        )
    
    async def create_refresh_token(self, payload: TokenPayload) -> JWTToken:
        """Create JWT refresh token"""
        
        jti = str(uuid4())
        now = datetime.utcnow()
        expires_at = now + timedelta(days=7)  # Long-lived
        
        claims = {
            "iss": self.issuer,
            "sub": str(payload.user_id),
            "aud": "codeflow-api",
            "iat": now.timestamp(),
            "exp": expires_at.timestamp(),
            "jti": jti,
            "type": "refresh",
            "organization_id": str(payload.organization_id)
        }
        
        token = jwt.encode(claims, self.private_key, algorithm=self.algorithm)
        
        return JWTToken(
            token=token,
            jti=jti,
            expires_at=expires_at,
            expires_in=604800  # 7 days
        )
    
    async def decode_token(self, token: str, verify_expiry: bool = True) -> TokenPayload:
        """Decode and validate JWT token"""
        
        try:
            # Decode token
            claims = jwt.decode(
                token, 
                self.public_key, 
                algorithms=[self.algorithm],
                audience="codeflow-api",
                issuer=self.issuer,
                options={"verify_exp": verify_expiry}
            )
            
            # Extract payload
            return TokenPayload(
                user_id=UUID(claims["sub"]),
                organization_id=UUID(claims["organization_id"]),
                email=claims["email"],
                jti=claims["jti"],
                exp=claims["exp"],
                type=claims.get("type", "access"),
                roles=[UUID(role_id) for role_id in claims.get("roles", [])]
            )
            
        except jwt.ExpiredSignatureError:
            raise JWTDecodeError("Token has expired")
        except jwt.InvalidTokenError as e:
            raise JWTDecodeError(f"Invalid token: {str(e)}")
    
    async def blacklist_token(self, jti: str, expires_at: datetime) -> None:
        """Add token to blacklist"""
        
        # Implementation would store in Redis or database
        await self.blacklist_storage.add(jti, expires_at)
    
    async def is_token_blacklisted(self, jti: str) -> bool:
        """Check if token is blacklisted"""
        
        return await self.blacklist_storage.exists(jti)
```

### 5. Integration Layer

#### 5.1 SSO Integration
```python
class SAMLService:
    """SAML 2.0 integration service"""
    
    def __init__(self, sso_repo: SSORepository, user_service: UserService):
        self.sso_repo = sso_repo
        self.user_service = user_service
    
    async def handle_saml_response(self, saml_response: str, 
                                 organization_id: UUID) -> AuthResult:
        """Handle SAML authentication response"""
        
        # Get SAML provider configuration
        provider = await self.sso_repo.get_saml_provider(organization_id)
        if not provider or not provider.enabled:
            raise SSOError("SAML not configured for organization")
        
        # Validate SAML response
        try:
            saml_data = self._validate_saml_response(saml_response, provider.config)
        except SAMLValidationError as e:
            raise SSOError(f"Invalid SAML response: {str(e)}")
        
        # Extract user attributes
        email = saml_data.get_attribute("email")
        first_name = saml_data.get_attribute("firstName")
        last_name = saml_data.get_attribute("lastName")
        
        if not email:
            raise SSOError("Email attribute not found in SAML response")
        
        # Find or create user
        user = await self.user_service.get_by_email(email)
        
        if not user:
            # JIT provisioning
            user = await self.user_service.create_sso_user(
                email=email,
                first_name=first_name,
                last_name=last_name,
                organization_id=organization_id,
                sso_provider_id=provider.id,
                external_id=saml_data.name_id
            )
        else:
            # Update user attributes if needed
            await self.user_service.update_from_sso(user.id, {
                "first_name": first_name,
                "last_name": last_name
            })
        
        # Record SSO authentication
        await self.sso_repo.record_sso_login(
            user_id=user.id,
            provider_id=provider.id,
            external_session_id=saml_data.session_index
        )
        
        return AuthResult(user=user, requires_mfa=False, sso_provider=provider)
```

## Deployment Architecture

### 1. Container Configuration
```dockerfile
# Multi-stage Dockerfile for AuthService
FROM python:3.11-slim as base

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

FROM base as development
COPY . .
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

FROM base as production
COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini .

# Create non-root user
RUN useradd --create-home --shell /bin/bash authservice
USER authservice

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 2. Kubernetes Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: auth-service
  namespace: codeflow
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: auth-service
  template:
    metadata:
      labels:
        app: auth-service
    spec:
      containers:
      - name: auth-service
        image: codeflow/auth-service:latest
        ports:
        - containerPort: 8000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: auth-db-credentials
              key: url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: redis-credentials
              key: url
        - name: JWT_PRIVATE_KEY
          valueFrom:
            secretKeyRef:
              name: jwt-keys
              key: private_key
        - name: JWT_PUBLIC_KEY
          valueFrom:
            secretKeyRef:
              name: jwt-keys
              key: public_key
        resources:
          requests:
            cpu: 200m
            memory: 512Mi
          limits:
            cpu: 1000m
            memory: 1Gi
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 8000
          initialDelaySeconds: 10
          periodSeconds: 10
        securityContext:
          allowPrivilegeEscalation: false
          runAsNonRoot: true
          runAsUser: 1000
          capabilities:
            drop:
            - ALL
```

This comprehensive system design provides a robust foundation for implementing a secure, scalable, and enterprise-ready authentication and authorization service that will serve as the security backbone of the CodeFlow AI platform.