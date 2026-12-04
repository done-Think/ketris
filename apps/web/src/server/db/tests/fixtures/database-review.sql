INSERT INTO tenants (id, name, slug, "updatedAt") VALUES ('review-tenant', 'Database review', 'database-review', now());
INSERT INTO users (id, "tenantId", name, email, "passwordHash", role, "updatedAt", "emailVerifiedAt")
SELECT 'review-user-' || i, 'review-tenant', 'Broker needle-' || i, 'review-' || i || '@example.test', 'not-used', 'AGENT', now(), now()
FROM generate_series(1, 10000) i;
INSERT INTO contacts (id, "tenantId", name, email, "createdAt", "updatedAt")
SELECT 'review-contact-' || i, 'review-tenant', 'Contact ' || i, 'contact-' || i || '@example.test', now() - i * interval '1 second', now()
FROM generate_series(1, 10000) i;
INSERT INTO leads (id, "tenantId", "responsibleId", name, phone, interest, budget, source, "createdAt", "updatedAt")
SELECT 'review-lead-' || i, 'review-tenant', 'review-user-' || i, 'Lead ' || i, '11999999999', 'Review', '1000', 'WEBSITE', now() - i * interval '1 second', now()
FROM generate_series(1, 10000) i;
INSERT INTO properties (id, "tenantId", "responsibleId", title, purpose, type, price, status, "createdAt", "updatedAt")
SELECT 'review-property-' || i, 'review-tenant', 'review-user-' || i, 'Property needle-' || i, 'RENT', 'APARTMENT', 1000 + i, 'PUBLISHED', now() - i * interval '1 second', now() - i * interval '1 second'
FROM generate_series(1, 10000) i;
INSERT INTO property_addresses (id, "tenantId", "propertyId", street, number, neighborhood, city, state, "zipCode", "updatedAt")
SELECT 'review-address-' || i, 'review-tenant', 'review-property-' || i, 'Street needle-' || i, i::text, 'Neighborhood ' || i, 'City ' || i, 'SP', '01001000', now()
FROM generate_series(1, 10000) i;
INSERT INTO opportunities (id, "tenantId", "propertyId", "responsibleId", "interestedName", "interestedEmail", "proposedValue", status, "createdAt", "updatedAt")
SELECT 'review-opportunity-' || i, 'review-tenant', 'review-property-' || i, 'review-user-' || i, 'Person needle-' || i, 'person-' || i || '@example.test', 1000 + i, 'ACCEPTED', now() - i * interval '1 second', now() - i * interval '1 second'
FROM generate_series(1, 10000) i;
INSERT INTO contracts (id, "tenantId", "propertyId", "sourceOpportunityId", code, amount, "dueDay", "startDate", "endDate", "adjustmentIndex", "guaranteeType", "createdAt", "updatedAt")
SELECT 'review-contract-' || i, 'review-tenant', 'review-property-' || i, 'review-opportunity-' || i, 'Contract needle-' || i, 1000 + i, 5, '2030-01-01', '2031-01-01', 'IPCA', 'DEPOSIT', now() - i * interval '1 second', now() - i * interval '1 second'
FROM generate_series(1, 9000) i;
INSERT INTO contract_parties (id, "tenantId", "contractId", role, name, cpf, email, "updatedAt")
SELECT 'review-party-' || i, 'review-tenant', 'review-contract-' || i, 'RENTER', 'Renter needle-' || i, 'test-only', 'renter-' || i || '@example.test', now()
FROM generate_series(1, 9000) i;
INSERT INTO charges (id, "tenantId", "contractId", code, description, amount, "dueDate", "createdAt", "updatedAt")
SELECT 'review-charge-' || i, 'review-tenant', 'review-contract-' || ((i - 1) % 9000 + 1), 'Charge needle-' || i, 'Description needle-' || i, 1000 + i, '2030-02-05', now() - i * interval '1 second', now() - i * interval '1 second'
FROM generate_series(1, 50000) i;
ANALYZE;
