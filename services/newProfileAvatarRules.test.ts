import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEMALE_3D_AVATAR_URI,
  MALE_3D_AVATAR_URI,
  formatProfileRoleLabel,
  getAvatarFrameConfig,
  normalizeProfileAvatarUrl,
  normalizeProfileGender,
  resolveUserAvatar,
} from './newProfileAvatarRules';

test('Male registered user resolves to the supplied male 3D avatar', () => {
  const result = resolveUserAvatar({ gender: 'Male' });
  assert.equal(result.kind, 'male');
  assert.equal(result.uri, MALE_3D_AVATAR_URI);
  assert.equal(result.gender, 'Male');
  assert.equal(result.isCustomPhoto, false);
});

test('Female registered user resolves to the supplied female 3D avatar', () => {
  const result = resolveUserAvatar({ gender: 'Female' });
  assert.equal(result.kind, 'female');
  assert.equal(result.uri, FEMALE_3D_AVATAR_URI);
  assert.equal(result.gender, 'Female');
  assert.equal(result.isCustomPhoto, false);
});

test('Gender normalization is case-insensitive and trims whitespace without guessing', () => {
  assert.equal(normalizeProfileGender('  male '), 'Male');
  assert.equal(normalizeProfileGender('FEMALE'), 'Female');
  assert.equal(normalizeProfileGender('Prasoona'), null);
  assert.equal(normalizeProfileGender('rahul@gmail.com'), null);
  assert.equal(normalizeProfileGender(''), null);
  assert.equal(normalizeProfileGender(undefined), null);
  assert.equal(normalizeProfileGender(null), null);
});

test('Missing or unspecified gender resolves to neutral default avatar', () => {
  const missing = resolveUserAvatar({});
  assert.equal(missing.kind, 'neutral');
  assert.equal(missing.uri, null);
  assert.equal(missing.gender, null);
  assert.equal(missing.isCustomPhoto, false);

  const nullUser = resolveUserAvatar(null);
  assert.equal(nullUser.kind, 'neutral');
  assert.equal(nullUser.uri, null);
});

test('Uploaded personal profile photo takes priority over gender without erasing gender', () => {
  const photoUrl = 'https://cdn.example.com/avatars/user-123.jpg';
  const maleWithPhoto = resolveUserAvatar({ gender: 'Male', avatarUrl: photoUrl });
  assert.equal(maleWithPhoto.kind, 'custom');
  assert.equal(maleWithPhoto.uri, photoUrl);
  assert.equal(maleWithPhoto.gender, 'Male');
  assert.equal(maleWithPhoto.isCustomPhoto, true);

  const femaleWithDataUrl = resolveUserAvatar({
    gender: 'Female',
    avatarUrl: 'data:image/png;base64,iVBORw0KGgo=',
  });
  assert.equal(femaleWithDataUrl.kind, 'custom');
  assert.equal(femaleWithDataUrl.gender, 'Female');
  assert.equal(femaleWithDataUrl.isCustomPhoto, true);
});

test('Clearing personal profile photo falls back to the registered gender 3D avatar', () => {
  const afterRemove = resolveUserAvatar({ gender: 'Female', avatarUrl: null });
  assert.equal(afterRemove.kind, 'female');
  assert.equal(afterRemove.uri, FEMALE_3D_AVATAR_URI);
  assert.equal(afterRemove.isCustomPhoto, false);

  const blankPhoto = resolveUserAvatar({ gender: 'Male', avatarUrl: '   ' });
  assert.equal(blankPhoto.kind, 'male');
  assert.equal(blankPhoto.uri, MALE_3D_AVATAR_URI);
});

test('Invalid avatar URLs are rejected so gender fallback remains safe', () => {
  assert.equal(normalizeProfileAvatarUrl('javascript:alert(1)'), null);
  const safe = resolveUserAvatar({ gender: 'Female', avatarUrl: 'javascript:alert(1)' });
  assert.equal(safe.kind, 'female');
  assert.equal(safe.uri, FEMALE_3D_AVATAR_URI);
});

test('Frame configuration and role labels return expected defaults', () => {
  assert.equal(getAvatarFrameConfig('male').backdropMode, 'studio_gray');
  assert.equal(getAvatarFrameConfig('female').backdropMode, 'checkerboard');
  assert.equal(formatProfileRoleLabel('customer'), 'Customer Account');
  assert.equal(formatProfileRoleLabel('supplier'), 'Supplier Account');
  assert.equal(formatProfileRoleLabel('manufacturer'), 'Manufacturer Account');
  assert.equal(formatProfileRoleLabel('verification_admin'), 'Admin Account');
});
