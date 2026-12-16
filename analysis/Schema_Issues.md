# Schema Analysis and Recommendations for ResolveX Mongoose Models

## 1. User Model Issues

### Issues Identified:
- **Missing Department Index**: `departmentId` references 'Department' model but no Department model exists in visible files, and no index exists for faster queries
- **Inconsistent Validation**: While most fields have validation (minlength/maxlength), `phone` and `skills` lack basic validation
- **Missing Unique Index**: `email` is unique but no index on `departmentId` for faster department-user lookups

### Recommendations:
1. Add unique index on `departmentId` for faster department-user queries
2. Add validation to `phone` field (pattern validation for phone numbers)
3. Add validation to `skills` array (min 1 item, max 10 items, unique values)
4. Add department reference model (if not existing) with proper schema

## 2. Incident Model Issues

### Issues Identified:
- **Missing Department Model**: `departmentId` references 'Department' but no Department model found in visible files
- **Inconsistent Indexing**: `assignedWorkerId` lacks index while `citizenId` has index
- **Data Consistency**: `dismissedDuplicates` references Incident but doesn't enforce uniqueness
- **Validation Gaps**: `priorityBreakdown.factors` lacks min/max validation despite being numeric fields
- **Timestamp Inconsistency**: `resolvedAt` can be set to any date without ensuring it's after `createdAt`

### Recommendations:
1. Implement Department model with proper schema and ensure it exists
2. Add index on `assignedWorkerId` for worker assignment queries
3. Add unique constraint to prevent duplicate incident dismissals
4. Add min/max validation to `priorityBreakdown.factors` values (0-100)
5. Add validation to ensure `resolvedAt` >= `createdAt` when set

## 3. Report Model Issues

### Issues Identified:
- **Missing Title Validation**: `title` has maxlength but no minlength validation
- **Inconsistent Indexing**: Compound index on `{incidentId: 1, createdAt: 1}` but no index on `{citizenId: 1, createdAt: -1}` for common queries
- **Missing Timestamps**: Some fields may not properly inherit timestamps

### Recommendations:
1. Add `minlength: 3` validation to `title` field
2. Add compound index on `{citizenId: 1, createdAt: -1}` for user report history queries
3. Verify all fields properly inherit timestamps

## 4. Assignment Model Issues

### Issues Identified:
- **Missing Department Validation**: `workerId` and `assignedBy` reference User but no validation ensuring they belong to same department
- **Inconsistent Indexing**: Only indexes on `workerId`/status but not on `incidentId` for faster incident lookups
- **Missing Validation**: `notes` field allows any string without length validation

### Recommendations:
1. Add department validation in schema or through pre-save middleware
2. Add index on `incidentId` for faster incident assignment lookups
3. Add minlength validation to `notes` field (min 10 characters)

## 5. Cross-Cutting Issues

### Issues Identified:
- **Inconsistent Index Types**: Some indexes are single field while others are compound
- **Missing Unique Constraints**: Several fields should have unique constraints but don't
- **Validation Gaps**: Some enum fields in schema don't match validator.js requirements
- **Missing Foreign Key Constraints**: No enforcement of document existence (Mongoose doesn't enforce this by default)

### Recommendations:
1. Standardize indexing strategy: compound indexes for common query patterns
2. Add unique constraints where business logic requires uniqueness
3. Align schema enums with validator.js enum definitions
4. Consider adding Mongoose middleware for business logic validation

## 6. Priority Score Validation

### Issues Identified:
- `priorityScore` in Incident model has `min: 0, max: 100` validation but `priorityBreakdown.factors` lack similar validation

### Recommendations:
1. Add validation to all numeric fields in `priorityBreakdown.factors` (severity, affectedPopulation, urgency, age, communitySupport) with appropriate min/max values
2. Consider adding calculated fields instead of stored breakdown to prevent inconsistencies

## 7. SLA Tracking Issues

### Issues Identified:
- `slaDeadline` in Incident model is required but no validation ensuring it's in the future
- `isOverdue` field is derived but not automatically calculated

### Recommendations:
1. Add validation to ensure `slaDeadline` is after current date
2. Consider removing `isOverdue` field and calculating on the fly or via middleware
3. Add index on `slaDeadline` for overdue queries