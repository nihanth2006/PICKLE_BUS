import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { FilterChips } from '@/components/common/FilterChips';
import { IMAGES } from '@/data/mock/pickleData';
import { useAppStore } from '@/store/useAppStore';
import { ingredientSchema } from '@/services';
import { translateCategory, useTranslation } from '@/lib/i18n';

const CATEGORIES = ['Fruit & vegetables', 'Spices', 'Oil', 'Salt & herbs'];
const UNITS: ('kg' | 'quintal' | 'L')[] = ['kg', 'quintal', 'L'];

export default function AddSupplierIngredientScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);
  const addSupplierIngredient = useAppStore((s) => s.addSupplierIngredient);

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Fruit & vegetables');
  const [grade, setGrade] = useState('');
  const [description, setDescription] = useState('');
  const [availableKg, setAvailableKg] = useState('500');
  const [minOrderKg, setMinOrderKg] = useState('50');
  const [pricePerKg, setPricePerKg] = useState('45');
  const [unit, setUnit] = useState<'kg' | 'quintal' | 'L'>('kg');
  const [origin, setOrigin] = useState('Chittoor, Andhra Pradesh');
  const [lotId, setLotId] = useState(`LOT-FPO-2026-${Math.floor(100 + Math.random() * 899)}`);
  const [leadTime, setLeadTime] = useState('2–3 working days');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const duplicateMatch = useMemo(() => {
    const cleanName = name.trim().toLowerCase();
    const cleanLot = lotId.trim().toLowerCase();
    return ingredients.find(
      (i) =>
        (cleanName.length > 2 && i.name.toLowerCase() === cleanName) ||
        (cleanLot.length > 3 && i.lotId.toLowerCase() === cleanLot)
    );
  }, [ingredients, name, lotId]);

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (name.trim().length < 2 || grade.trim().length < 2) {
        setErrorMsg(t('supplier.ingredients.errStep1'));
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if ((Number(availableKg) || 0) < 0 || (Number(pricePerKg) || 0) <= 0) {
        setErrorMsg(t('supplier.ingredients.errStep2'));
        return;
      }
      setStep(3);
    }
  };

  const handlePublish = () => {
    const parsed = ingredientSchema.safeParse({
      name: name.trim(),
      category,
      grade: grade.trim(),
      description: description.trim(),
      availableKg,
      minOrderKg,
      pricePerKg,
      origin: origin.trim(),
      lotId: lotId.trim(),
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Check all required fields');
      return;
    }

    const qty = Number(availableKg) || 0;
    addSupplierIngredient({
      name: parsed.data.name,
      category: parsed.data.category,
      grade: parsed.data.grade,
      description: parsed.data.description || `${parsed.data.grade} sourced from ${parsed.data.origin}.`,
      availableKg: qty,
      minOrderKg: Number(minOrderKg) || 50,
      pricePerKg: Number(pricePerKg) || 40,
      unit,
      status: qty === 0 ? 'Unavailable' : qty < 500 ? 'Low stock' : 'Available',
      origin: parsed.data.origin,
      lotId: parsed.data.lotId,
      leadTime,
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      image: category === 'Spices' ? IMAGES.chilli : category === 'Oil' ? IMAGES.spices : IMAGES.mango,
    });
    router.replace('/supplier/(tabs)/inventory');
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title={t('supplier.screens.addIngredient')} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Progress */}
          <View style={styles.stepRow}>
            {[1, 2, 3].map((n) => (
              <View key={n} style={[styles.stepBar, n <= step && styles.stepBarActive]} />
            ))}
          </View>
          <Text style={styles.stepLabel}>
            {t('supplier.ingredients.stepLabel', {
              step,
              title:
                step === 1
                  ? t('supplier.ingredients.step1Title')
                  : step === 2
                  ? t('supplier.ingredients.step2Title')
                  : t('supplier.ingredients.step3Title'),
            })}
          </Text>

          {duplicateMatch && (
            <View style={styles.warnBox}>
              <FrostedBackdrop intensity={20} />
              <Ionicons name="warning-outline" size={18} color={Burgundy.goldLight} />
              <Text style={styles.warnText}>
                {t('supplier.ingredients.duplicateWarn', {
                  name: duplicateMatch.name,
                  lot: duplicateMatch.lotId,
                })}
              </Text>
            </View>
          )}

          {errorMsg && (
            <View style={styles.errBox}>
              <FrostedBackdrop intensity={20} />
              <Text style={styles.errText}>{errorMsg}</Text>
            </View>
          )}

          {step === 1 && (
            <View style={styles.card}>
              <FrostedBackdrop intensity={22} />
              <Text style={styles.label}>{t('supplier.ingredients.nameField')}</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t('supplier.ingredients.namePlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />

              <Text style={styles.label}>{t('supplier.ingredients.categoryField')}</Text>
              <FilterChips
                options={CATEGORIES}
                selected={category}
                onSelect={setCategory}
                getLabel={(opt) => translateCategory(opt)}
              />

              <Text style={styles.label}>{t('supplier.ingredients.gradeField')}</Text>
              <TextInput
                value={grade}
                onChangeText={setGrade}
                placeholder={t('supplier.ingredients.gradePlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />

              <Text style={styles.label}>{t('supplier.ingredients.notesField')}</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder={t('supplier.ingredients.notesPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                multiline
                style={[styles.input, { minHeight: 74, textAlignVertical: 'top', paddingTop: 10 }]}
              />
            </View>
          )}

        {step === 2 && (
          <View style={styles.card}>
            <FrostedBackdrop intensity={22} />
            <Text style={styles.label}>{t('supplier.ingredients.unitField')}</Text>
            <View style={styles.unitRow}>
              {UNITS.map((u) => (
                <Pressable
                  key={u}
                  onPress={() => setUnit(u)}
                  style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
                >
                  <Text style={[styles.unitText, unit === u && styles.unitTextActive]}>{u}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>
              {t('supplier.ingredients.availQtyField', { unit })}
            </Text>
            <TextInput
              value={availableKg}
              onChangeText={setAvailableKg}
              keyboardType="numeric"
              placeholder="500"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>
              {t('supplier.ingredients.minOrderField', { unit })}
            </Text>
            <TextInput
              value={minOrderKg}
              onChangeText={setMinOrderKg}
              keyboardType="numeric"
              placeholder="50"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>
              {t('supplier.ingredients.basePriceField', { unit })}
            </Text>
            <TextInput
              value={pricePerKg}
              onChangeText={setPricePerKg}
              keyboardType="numeric"
              placeholder="45"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
          </View>
        )}

        {step === 3 && (
          <View style={styles.card}>
            <FrostedBackdrop intensity={22} />
            <Text style={styles.label}>{t('supplier.ingredients.originField')}</Text>
            <TextInput
              value={origin}
              onChangeText={setOrigin}
              placeholder={t('supplier.ingredients.specOrigin')}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>{t('supplier.ingredients.lotField')}</Text>
            <TextInput
              value={lotId}
              onChangeText={setLotId}
              placeholder="LOT-FPO-..."
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>{t('supplier.ingredients.leadTimeField')}</Text>
            <TextInput
              value={leadTime}
              onChangeText={setLeadTime}
              placeholder="2–3 working days"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
          </View>
        )}

        <View style={styles.navRow}>
          {step > 1 && (
            <View style={{ flex: 1 }}>
              <Button title={t('actions.back')} variant="secondary" onPress={() => setStep(step - 1)} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            {step < 3 ? (
              <Button title={t('actions.continue')} onPress={handleNext} />
            ) : (
              <Button title={t('supplier.ingredients.publishListingBtn')} onPress={handlePublish} />
            )}
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  stepRow: { flexDirection: 'row', gap: 6, marginTop: 16 },
  stepBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Burgundy.glassBorder },
  stepBarActive: { backgroundColor: Burgundy.gold },
  stepLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight, marginTop: 8, marginBottom: 12 },
  warnBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    marginBottom: 12,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  warnText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight, flex: 1 },
  errBox: {
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255,180,172,0.30)',
    borderRadius: Radii.md,
    padding: 10,
    marginBottom: 12,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  errText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    marginBottom: 18,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 4 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBtnActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  unitText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  unitTextActive: { color: Burgundy.cream },
  navRow: { flexDirection: 'row', gap: 10 },
});
