// ======================
// SECURITY MODULE v3.2.1
// Advanced Protection System
// ======================

import crypto from 'crypto';
import validator from 'validator';

class SecurityShield {
    constructor() {
        this.threatLevel = 0;
        this.encryptionKey = null;
        this.initializeSecurity();
    }

    initializeSecurity() {
        this.setupEncryption();
        this.setupValidators();
        this.setupFirewall();
        this.enableAutoProtection();
    }

    setupEncryption() {
        this.encryptionKey = crypto.randomBytes(32);
        this.iv = crypto.randomBytes(16);
    }

    setupValidators() {
        this.validationPatterns = {
            email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
            phone: /^\+?[1-9]\d{1,14}$/,
            password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{12,}$/,
            sqlInjection: /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|EXEC|--|;|OR|AND)\b)/gi,
            xssPattern: /(<script|javascript:|on\w+\s*=)/gi
        };
    }

    setupFirewall() {
        this.firewallRules = {
            maxRequestSize: 1024 * 1024 * 5,
            maxRequestsPerMinute: 100,
            blockedIPs: new Set(),
            suspiciousActivities: new Map()
        };
    }

    enableAutoProtection() {
        this.autoSanitize = true;
        this.encryptByDefault = true;
        this.logViolations = true;
    }

    // ======================
    // ENCRYPTION SYSTEM
    // ======================

    encryptData(data, algorithm = 'aes-256-gcm') {
        try {
            if (typeof data !== 'string') {
                data = JSON.stringify(data);
            }

            const cipher = crypto.createCipheriv(algorithm, this.encryptionKey, this.iv);
            let encrypted = cipher.update(data, 'utf8', 'hex');
            encrypted += cipher.final('hex');

            const authTag = cipher.getAuthTag();

            return {
                encrypted,
                iv: this.iv.toString('hex'),
                tag: authTag.toString('hex'),
                algorithm,
                timestamp: Date.now()
            };
        } catch (error) {
            this.logSecurityEvent('ENCRYPTION_FAILURE', error.message);
            throw new SecurityError('Encryption failed');
        }
    }

    decryptData(encryptedData) {
        try {
            const decipher = crypto.createDecipheriv(
                encryptedData.algorithm,
                this.encryptionKey,
                Buffer.from(encryptedData.iv, 'hex')
            );

            decipher.setAuthTag(Buffer.from(encryptedData.tag, 'hex'));
            let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
            decrypted += decipher.final('utf8');

            return JSON.parse(decrypted);
        } catch (error) {
            this.logSecurityEvent('DECRYPTION_FAILURE', error.message);
            throw new SecurityError('Decryption failed - possible tampering');
        }
    }

    // ======================
    // INPUT VALIDATION
    // ======================

    validateInput(input, type, options = {}) {
        const validationResults = {
            isValid: false,
            sanitized: null,
            threats: []
        };

        // Type checking
        if (!input || typeof input !== 'string') {
            validationResults.threats.push('INVALID_INPUT_TYPE');
            return validationResults;
        }

        // Length validation
        if (options.maxLength && input.length > options.maxLength) {
            validationResults.threats.push('INPUT_TOO_LONG');
        }

        if (options.minLength && input.length < options.minLength) {
            validationResults.threats.push('INPUT_TOO_SHORT');
        }

        // SQL Injection prevention
        if (this.detectSQLInjection(input)) {
            validationResults.threats.push('SQL_INJECTION_ATTEMPT');
        }

        // XSS prevention
        if (this.detectXSS(input)) {
            validationResults.threats.push('XSS_ATTEMPT');
        }

        // Type-specific validation
        switch (type) {
            case 'email':
                if (!this.validateEmail(input)) {
                    validationResults.threats.push('INVALID_EMAIL');
                }
                break;
            case 'password':
                if (!this.validatePassword(input)) {
                    validationResults.threats.push('WEAK_PASSWORD');
                }
                break;
            case 'url':
                if (!this.validateURL(input)) {
                    validationResults.threats.push('INVALID_URL');
                }
                break;
            case 'phone':
                if (!this.validatePhone(input)) {
                    validationResults.threats.push('INVALID_PHONE');
                }
                break;
        }

        // Sanitization
        validationResults.sanitized = this.sanitizeInput(input);
        validationResults.isValid = validationResults.threats.length === 0;

        if (validationResults.threats.length > 0) {
            this.logSecurityEvent('VALIDATION_FAILURE', {
                type,
                threats: validationResults.threats
            });
        }

        return validationResults;
    }

    detectSQLInjection(input) {
        return this.validationPatterns.sqlInjection.test(input);
    }

    detectXSS(input) {
        return this.validationPatterns.xssPattern.test(input);
    }

    validateEmail(email) {
        return validator.isEmail(email) &&
               this.validationPatterns.email.test(email);
    }

    validatePassword(password) {
        return this.validationPatterns.password.test(password);
    }

    validateURL(url) {
        return validator.isURL(url, {
            protocols: ['http', 'https'],
            require_protocol: true
        });
    }

    validatePhone(phone) {
        return this.validationPatterns.phone.test(phone);
    }

    sanitizeInput(input) {
        let sanitized = input;

        // Remove null bytes
        sanitized = sanitized.replace(/\0/g, '');

        // Escape HTML
        sanitized = sanitized
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/\//g, '&#x2F;');

        // Trim whitespace
        sanitized = sanitized.trim();

        return sanitized;
    }

    // ======================
    // FIREBASE COMPATIBILITY
    // ======================

    prepareForFirebase(data) {
        const preparedData = {};

        Object.keys(data).forEach(key => {
            // Firebase key restrictions
            if (!this.isValidFirebaseKey(key)) {
                throw new SecurityError(`Invalid Firebase key: ${key}`);
            }

            // Firebase value restrictions
            const value = data[key];
            preparedData[key] = this.prepareFirebaseValue(value);
        });

        // Add security metadata
        preparedData._security = {
            encrypted: this.encryptByDefault,
            timestamp: Date.now(),
            checksum: this.generateChecksum(data)
        };

        return preparedData;
    }

    isValidFirebaseKey(key) {
        // Firebase key restrictions
        return key.length > 0 &&
               key.length <= 768 &&
               !key.includes('.') &&
               !key.includes('$') &&
               !key.includes('#') &&
               !key.includes('[') &&
               !key.includes(']') &&
               !key.includes('/');
    }

    prepareFirebaseValue(value) {
        // Convert undefined to null for Firebase
        if (value === undefined) {
            return null;
        }

        // Recursively prepare objects
        if (typeof value === 'object' && value !== null) {
            if (Array.isArray(value)) {
                return value.map(item => this.prepareFirebaseValue(item));
            }
            return this.prepareForFirebase(value);
        }

        return value;
    }

    // ======================
    // REQUEST PROTECTION
    // ======================

    analyzeRequest(request) {
        const analysis = {
            threats: [],
            riskLevel: 'LOW',
            recommendedAction: 'PROCEED'
        };

        // IP analysis
        if (this.isIPBlocked(request.ip)) {
            analysis.threats.push('BLOCKED_IP');
            analysis.riskLevel = 'CRITICAL';
            analysis.recommendedAction = 'BLOCK';
        }

        // Rate limiting check
        if (this.isRateLimited(request.ip)) {
            analysis.threats.push('RATE_LIMIT_EXCEEDED');
            analysis.riskLevel = 'HIGH';
            analysis.recommendedAction = 'THROTTLE';
        }

        // Request size validation
        if (request.size > this.firewallRules.maxRequestSize) {
            analysis.threats.push('REQUEST_TOO_LARGE');
            analysis.riskLevel = 'MEDIUM';
        }

        // Headers analysis
        if (!this.validateHeaders(request.headers)) {
            analysis.threats.push('SUSPICIOUS_HEADERS');
            analysis.riskLevel = 'MEDIUM';
        }

        // Payload analysis
        if (request.body && this.containsMaliciousPayload(request.body)) {
            analysis.threats.push('MALICIOUS_PAYLOAD');
            analysis.riskLevel = 'HIGH';
            analysis.recommendedAction = 'BLOCK';
        }

        // Update threat level
        if (analysis.threats.length > 0) {
            this.threatLevel += analysis.threats.length;
            this.logSecurityEvent('REQUEST_THREATS', {
                ip: request.ip,
                threats: analysis.threats,
                riskLevel: analysis.riskLevel
            });
        }

        return analysis;
    }

    isIPBlocked(ip) {
        return this.firewallRules.blockedIPs.has(ip);
    }

    isRateLimited(ip) {
        const now = Date.now();
        const activities = this.firewallRules.suspiciousActivities.get(ip) || [];

        // Clean old activities
        const recentActivities = activities.filter(time => now - time < 60000);

        if (recentActivities.length >= this.firewallRules.maxRequestsPerMinute) {
            return true;
        }

        // Add current activity
        recentActivities.push(now);
        this.firewallRules.suspiciousActivities.set(ip, recentActivities);

        return false;
    }

    validateHeaders(headers) {
        // Check for common attack headers
        const suspiciousHeaders = [
            'x-forwarded-for',
            'x-real-ip',
            'x-attack',
            'x-inject'
        ];

        return !Object.keys(headers).some(header =>
            suspiciousHeaders.includes(header.toLowerCase())
        );
    }

    containsMaliciousPayload(body) {
        if (typeof body === 'string') {
            return this.detectSQLInjection(body) ||
                   this.detectXSS(body) ||
                   this.containsMaliciousPatterns(body);
        }
        return false;
    }

    containsMaliciousPatterns(input) {
        const patterns = [
            /eval\s*\(/i,
            /document\.cookie/i,
            /localStorage/i,
            /sessionStorage/i,
            /<iframe/i,
            /<embed/i,
            /<object/i
        ];

        return patterns.some(pattern => pattern.test(input));
    }

    // ======================
    // SECURITY UTILITIES
    // ======================

    generateChecksum(data) {
        const str = typeof data === 'string' ? data : JSON.stringify(data);
        return crypto
            .createHash('sha256')
            .update(str)
            .digest('hex');
    }

    generateSecureToken(length = 32) {
        return crypto.randomBytes(length).toString('hex');
    }

    hashPassword(password, salt = null) {
        const saltToUse = salt || crypto.randomBytes(16).toString('hex');
        const hash = crypto
            .pbkdf2Sync(password, saltToUse, 100000, 64, 'sha512')
            .toString('hex');

        return {
            hash,
            salt: saltToUse,
            algorithm: 'pbkdf2-sha512'
        };
    }

    verifyPassword(password, hash, salt) {
        const newHash = this.hashPassword(password, salt);
        return crypto.timingSafeEqual(
            Buffer.from(newHash.hash),
            Buffer.from(hash)
        );
    }

    // ======================
    // LOGGING & MONITORING
    // ======================

    logSecurityEvent(eventType, details) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            event: eventType,
            details,
            threatLevel: this.threatLevel,
            sessionId: this.generateSecureToken(16)
        };

        // Console log in development
        if (process.env.NODE_ENV !== 'production') {
            console.warn(`[SECURITY] ${eventType}:`, details);
        }

        // Here you would send to your logging service
        this.sendToSecurityLog(logEntry);
    }

    sendToSecurityLog(logEntry) {
        // Implement your logging service integration here
        // Example: Firebase, Sentry, ELK Stack, etc.
        try {
            // Firebase Firestore example (uncomment and configure)
            // db.collection('security_logs').add(logEntry);

            // Or send to external monitoring service
            // fetch('https://your-monitoring-service.com/log', {
            //     method: 'POST',
            //     body: JSON.stringify(logEntry)
            // });
        } catch (error) {
            console.error('Failed to send security log:', error);
        }
    }

    // ======================
    // VULNERABILITY PROTECTION
    // ======================

    protectAgainstVulnerabilities() {
        const protections = {
            // 1. CSRF Protection
            csrfProtection: this.enableCSRFProtection(),

            // 2. Clickjacking Protection
            clickjackingProtection: this.enableClickjackingProtection(),

            // 3. HSTS Enforcement
            hstsEnforcement: this.enableHSTS(),

            // 4. Content Security Policy
            csp: this.enableCSP(),

            // 5. XSS Protection Headers
            xssProtection: this.enableXSSProtection(),

            // 6. MIME Sniffing Prevention
            mimeSniffingProtection: this.preventMIMESniffing(),

            // 7. Referrer Policy
            referrerPolicy: this.setReferrerPolicy(),

            // 8. CORS Configuration
            corsProtection: this.configureCORS(),

            // 9. Session Security
            sessionSecurity: this.secureSessions(),

            // 10. File Upload Protection
            uploadProtection: this.secureFileUploads(),

            // 11. API Rate Limiting
            rateLimiting: this.enableRateLimiting(),

            // 12. Input Validation
            inputValidation: this.enforceInputValidation(),

            // 13. Output Encoding
            outputEncoding: this.enforceOutputEncoding(),

            // 14. Error Handling
            errorHandling: this.secureErrorHandling(),

            // 15. Dependency Security
            dependencySecurity: this.checkDependencies(),

            // 16. SSL/TLS Enforcement
            sslEnforcement: this.enforceSSL(),

            // 17. Directory Traversal Protection
            directoryTraversalProtection: this.preventDirectoryTraversal(),

            // 18. Command Injection Protection
            commandInjectionProtection: this.preventCommandInjection(),

            // 19. Insecure Deserialization Protection
            deserializationProtection: this.preventInsecureDeserialization(),

            // 20. XXE Protection
            xxeProtection: this.preventXXE(),

            // 21. Security Headers
            securityHeaders: this.setSecurityHeaders(),

            // 22. Regular Security Audits
            securityAudits: this.performSecurityAudit()
        };

        return protections;
    }

    enableCSRFProtection() {
        return {
            tokenRequired: true,
            sameSite: 'Strict',
            httpOnly: true
        };
    }

    enableCSP() {
        return {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"],
            fontSrc: ["'self'"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'"],
            frameSrc: ["'none'"]
        };
    }

    secureErrorHandling() {
        return {
            showGenericMessages: true,
            logDetailedErrors: false,
            noStackTraces: true
        };
    }

    performSecurityAudit() {
        const auditResults = {
            timestamp: Date.now(),
            vulnerabilities: [],
            recommendations: []
        };

        // Check for common vulnerabilities
        if (!this.encryptionKey) {
            auditResults.vulnerabilities.push('NO_ENCRYPTION_KEY');
            auditResults.recommendations.push('Generate strong encryption key');
        }

        if (this.threatLevel > 10) {
            auditResults.vulnerabilities.push('HIGH_THREAT_LEVEL');
            auditResults.recommendations.push('Review security logs immediately');
        }

        return auditResults;
    }
}

// ======================
// ERROR HANDLING
// ======================

class SecurityError extends Error {
    constructor(message, code = 'SECURITY_ERROR') {
        super(message);
        this.name = 'SecurityError';
        this.code = code;
        this.timestamp = new Date().toISOString();
        this.severity = 'HIGH';
    }

    toJSON() {
        return {
            error: this.name,
            code: this.code,
            message: this.message,
            timestamp: this.timestamp,
            severity: this.severity
        };
    }
}

// ======================
// MIDDLEWARE INTEGRATION
// ======================

function securityMiddleware(securityShield) {
    return async (req, res, next) => {
        try {
            // Analyze request
            const analysis = securityShield.analyzeRequest({
                ip: req.ip,
                headers: req.headers,
                body: req.body,
                size: parseInt(req.headers['content-length']) || 0
            });

            // Block if critical threat
            if (analysis.recommendedAction === 'BLOCK') {
                return res.status(403).json({
                    error: 'Access denied',
                    reason: 'Security threat detected'
                });
            }

            // Throttle if rate limited
            if (analysis.recommendedAction === 'THROTTLE') {
                res.setHeader('Retry-After', '60');
                return res.status(429).json({
                    error: 'Too many requests'
                });
            }

            // Add security headers
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Frame-Options', 'DENY');
            res.setHeader('X-XSS-Protection', '1; mode=block');
            res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

            // Continue with request
            req.security = { analysis };
            next();
        } catch (error) {
            securityShield.logSecurityEvent('MIDDLEWARE_ERROR', error.message);
            res.status(500).json({
                error: 'Internal server error'
            });
        }
    };
}

// ======================
// EXPORTS
// ======================

export {
    SecurityShield,
    SecurityError,
    securityMiddleware
};

export default SecurityShield;
