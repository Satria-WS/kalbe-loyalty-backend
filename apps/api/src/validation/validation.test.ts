import { describe, expect, it } from 'vitest';
import { AppError } from '../utils/app-error';
import { validate } from '../utils/validate';
import { loginValidation } from './auth.validation';
import { adminUserUpdateValidation, userCreateValidation } from './user.validation';
import { movementValidation, transferValidation } from './inventory.validation';
import { productCreateValidation, productPatchValidation } from './product.validation';
import { referenceValidation } from './reference.validation';

const validUuid = '123e4567-e89b-12d3-a456-426614174000';

// Calls `action` and returns the AppError it must throw.
function getBadRequestError(action: () => unknown): AppError {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).statusCode).toBe(400);
    return error as AppError;
  }
  throw new Error('Expected validation to fail with 400');
}

describe('validate() helper', () => {
  it('returns cleaned data for valid input', () => {
    const result = validate(movementValidation, {
      type: 'RECEIPT_IN',
      quantity: '5',
      locationId: 'loc-1',
    });
    expect(result.quantity).toBe(5);
  });

  it('throws a readable AppError 400 message for invalid input', () => {
    const error = getBadRequestError(() => validate(loginValidation, { email: 'bad' }));
    expect(error.message.length).toBeGreaterThan(0);
    expect(error.message).toContain('email');
  });
});

describe('auth validation', () => {
  it('accepts a valid login and rejects an invalid email', () => {
    expect(() =>
      validate(loginValidation, { email: 'user@example.com', password: 'secret' }),
    ).not.toThrow();
    getBadRequestError(() => validate(loginValidation, { email: 'nope', password: 'secret' }));
  });

  it('rejects unknown fields', () => {
    getBadRequestError(() =>
      validate(loginValidation, { email: 'user@example.com', password: 'x', extra: true }),
    );
  });
});

describe('user validation', () => {
  it('requires the mandatory user fields', () => {
    getBadRequestError(() =>
      validate(userCreateValidation, { first_name: 'A', email: 'a@b.co', password: '12345' }),
    );
  });

  it('allows optional profile fields to be null or empty', () => {
    const body = validate(userCreateValidation, {
      first_name: 'A',
      last_name: null,
      address: '',
      email: 'a@b.co',
      password: '12345',
      roles: [1],
      company: '',
    });
    expect(body.last_name).toBeNull();
    expect(body.address).toBe('');
  });

  it('requires at least one field for admin update', () => {
    getBadRequestError(() => validate(adminUserUpdateValidation, {}));
    expect(() => validate(adminUserUpdateValidation, { companyId: validUuid })).not.toThrow();
  });

  it('rejects non-positive role ids in admin update', () => {
    getBadRequestError(() => validate(adminUserUpdateValidation, { roleIds: [0] }));
  });
});

describe('product validation', () => {
  const validProduct = {
    name: 'Product A',
    sku: 'SKU-1',
    originSku: 'ORIG-1',
    unitPrice: '100',
    sellingPrice: 150,
    weight: 10,
    tierId: validUuid,
    categoryId: validUuid,
    packingId: validUuid,
  };

  it('coerces numbers and defaults supplierIds to an empty array on create', () => {
    const body = validate(productCreateValidation, validProduct);
    expect(body.unitPrice).toBe(100);
    expect(body.supplierIds).toEqual([]);
  });

  it('rejects unknown fields on create', () => {
    getBadRequestError(() =>
      validate(productCreateValidation, { ...validProduct, unexpected: 'value' }),
    );
  });

  it('accepts a patch with one field and keeps supplierIds undefined when omitted', () => {
    const body = validate(productPatchValidation, { name: 'New name' });
    expect(body.name).toBe('New name');
    expect(body.supplierIds).toBeUndefined();
  });

  it('rejects an empty patch and unknown patch fields', () => {
    getBadRequestError(() => validate(productPatchValidation, {}));
    getBadRequestError(() => validate(productPatchValidation, { unknown: true }));
  });
});

describe('inventory validation', () => {
  it('coerces quantity and date for a movement', () => {
    const body = validate(movementValidation, {
      type: 'ISSUE_OUT',
      quantity: '3',
      locationId: 'loc-1',
      date: '2026-01-01',
    });
    expect(body.quantity).toBe(3);
    expect(body.date).toBeInstanceOf(Date);
  });

  it('rejects negative quantities and unknown fields', () => {
    getBadRequestError(() =>
      validate(movementValidation, { type: 'ISSUE_OUT', quantity: -1, locationId: 'loc-1' }),
    );
    getBadRequestError(() =>
      validate(movementValidation, {
        type: 'ISSUE_OUT',
        quantity: 1,
        locationId: 'loc-1',
        extra: true,
      }),
    );
  });

  it('supports transfers', () => {
    const body = validate(transferValidation, {
      quantity: 2,
      fromLocationId: 'loc-1',
      toLocationId: 'loc-2',
    });
    expect(body.quantity).toBe(2);
  });
});

describe('reference validation', () => {
  it('requires all supplier fields on create', () => {
    getBadRequestError(() => validate(referenceValidation('supplier'), { name: 'Supplier' }));
  });

  it('allows a partial update with one field', () => {
    const body = validate(referenceValidation('supplier', true), { name: 'Supplier' });
    expect(body).toEqual({ name: 'Supplier' });
  });

  it('rejects an empty partial update and unknown fields', () => {
    getBadRequestError(() => validate(referenceValidation('tier', true), {}));
    getBadRequestError(() =>
      validate(referenceValidation('tier', true), { name: 'Gold', extra: true }),
    );
  });

  it('coerces the packing price on create', () => {
    const body = validate(referenceValidation('packing'), {
      name: 'Box',
      dimension: '10x10',
      price: '5000',
    }) as Record<string, unknown>;
    expect(body.price).toBe(5000);
  });
});
