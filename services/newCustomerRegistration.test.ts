import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_GENDER_OPTIONS, customerRegisterSchema } from './index';

describe('Customer Registration Schema (Gender)', () => {
  const validBase = {
    fullName: 'Ananya Reddy',
    email: 'ananya@example.in',
    mobile: '+91 9876543210',
    password: 'password123',
  };

  it('exposes Male and Female options and accepts both', () => {
    assert.deepEqual([...CUSTOMER_GENDER_OPTIONS], ['Male', 'Female']);

    const maleRes = customerRegisterSchema.safeParse({ ...validBase, gender: 'Male' });
    assert.equal(maleRes.success, true);

    const femaleRes = customerRegisterSchema.safeParse({ ...validBase, gender: 'Female' });
    assert.equal(femaleRes.success, true);
  });

  it('requires selecting Male or Female during customer signup', () => {
    const emptyRes = customerRegisterSchema.safeParse({ ...validBase, gender: '' });
    assert.equal(emptyRes.success, false);
    if (!emptyRes.success) {
      assert.equal(emptyRes.error.issues[0]?.message, 'Please select your gender');
    }

    const invalidRes = customerRegisterSchema.safeParse({ ...validBase, gender: 'Other' });
    assert.equal(invalidRes.success, false);
  });
});
