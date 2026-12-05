import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TopBar } from '@/components/common/TopBar';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { manufacturerSupabaseRepository } from '@/data/repositories/manufacturerSupabaseRepository';
import { useAppStore } from '@/store/useAppStore';
import {
  CustomerProduct,
  ProductTasteAttributeValues,
  TasteAttributeSubmission,
} from '@/types';

const SPICE_OPTIONS: ProductTasteAttributeValues['spiceLevel'][] = [
  'Mild',
  'Medium',
  'Spicy',
  'Extra spicy',
];
const TANG_OPTIONS: ProductTasteAttributeValues['tanginess'][] = ['Mild', 'Balanced', 'Sharp'];
const OIL_OPTIONS: ProductTasteAttributeValues['oilBase'][] = ['Sesame', 'Groundnut', 'Mustard'];

export default function ManufacturerTasteSubmissionsScreen() {
  const router = useRouter();
  const customerUser = useAppStore((state) => state.customerUser);
  const manufacturerProfile = useAppStore((state) => state.manufacturerProfile);
  const showToast = useAppStore((state) => state.showToast);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const isApproved = !isAdmin && manufacturerProfile?.status === 'Approved';

  const [products, setProducts] = useState<CustomerProduct[]>([]);
  const [submissions, setSubmissions] = useState<TasteAttributeSubmission[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [search, setSearch] = useState('');
  const [spiceLevel, setSpiceLevel] =
    useState<ProductTasteAttributeValues['spiceLevel']>('Medium');
  const [tanginess, setTanginess] =
    useState<ProductTasteAttributeValues['tanginess']>('Balanced');
  const [oilBase, setOilBase] = useState<ProductTasteAttributeValues['oilBase']>('Sesame');
  const [heroIngredients, setHeroIngredients] = useState('');
  const [containsGarlic, setContainsGarlic] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedProduct = products.find((product) => product.id === selectedProductId);
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products
      .filter((product) => !query || product.name.toLowerCase().includes(query))
      .slice(0, 12);
  }, [products, search]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    const [productResult, submissionResult] = await Promise.all([
      manufacturerSupabaseRepository.fetchTasteSubmissionProducts(),
      manufacturerSupabaseRepository.fetchOwnTasteSubmissions(),
    ]);
    setLoading(false);
    if (productResult.error || !productResult.products) {
      setError(productResult.error ?? 'Unable to load catalog products.');
      return;
    }
    if (submissionResult.error) {
      setError(submissionResult.error);
      return;
    }
    setProducts(productResult.products);
    setSubmissions(submissionResult.submissions);
  };

  useEffect(() => {
    if (isApproved) void loadData();
  }, [isApproved]);

  const selectProduct = (product: CustomerProduct) => {
    setSelectedProductId(product.id);
    setSearch(product.name);
    const attributes = product.tasteAttributes;
    setSpiceLevel(attributes?.spiceLevel ?? product.spiceLevel);
    setTanginess(
      attributes?.tanginess ??
        (product.tangyLevel === 'Low' ? 'Mild' : product.tangyLevel === 'Tangy' ? 'Sharp' : 'Balanced')
    );
    setOilBase(attributes?.oilBase ?? 'Sesame');
    setHeroIngredients(attributes?.heroIngredients.join(', ') ?? '');
    setContainsGarlic(attributes?.containsGarlic ?? true);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!selectedProduct) {
      setError('Choose a customer catalog product first.');
      return;
    }
    const tags = heroIngredients
      .split(/[,;]/)
      .map((ingredient) => ingredient.trim())
      .filter(Boolean);
    if (tags.length === 0) {
      setError('Add at least one hero ingredient tag.');
      return;
    }

    setSaving(true);
    setError(null);
    const result = await manufacturerSupabaseRepository.submitTasteAttributes({
      productId: selectedProduct.id,
      attributes: { spiceLevel, tanginess, oilBase, heroIngredients: tags, containsGarlic },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? 'Unable to submit taste characteristics.');
      return;
    }
    showToast('Taste characteristics submitted for administrator approval');
    await loadData();
  };

  if (!isApproved) {
    return (
      <View style={styles.root}>
        <TopBar title="Taste submissions" showBack />
        <View style={styles.center}>
          <Ionicons name="lock-closed-outline" size={32} color={Colors.chiliRedDark} />
          <Text style={styles.title}>Approved Manufacturer Access Required</Text>
          <Text style={styles.body}>
            Taste characteristic proposals can be submitted only by approved manufacturers.
          </Text>
          <Button title="Return" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <TopBar title="Taste submissions" showBack />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primaryGreen} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Submit actual taste characteristics</Text>
          <Text style={styles.body}>
            Select a PicklePro catalog item and submit manufacturer-confirmed details. Changes
            remain unpublished until an administrator approves them.
          </Text>

          {error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.field}>
            <Text style={styles.label}>Customer catalog product *</Text>
            <TextInput
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setSelectedProductId('');
              }}
              placeholder="Search pickle varieties"
              placeholderTextColor={Colors.muted}
              style={styles.input}
            />
            {!selectedProduct && search.length > 0 && (
              <View style={styles.productOptions}>
                {filteredProducts.map((product) => (
                  <Pressable
                    key={product.id}
                    onPress={() => selectProduct(product)}
                    style={styles.productOption}
                  >
                    <Text style={styles.optionText}>{product.name}</Text>
                    <Ionicons name="chevron-forward" size={15} color={Colors.muted} />
                  </Pressable>
                ))}
                {filteredProducts.length === 0 && (
                  <Text style={styles.emptyText}>No catalog varieties match that search.</Text>
                )}
              </View>
            )}
          </View>

          {selectedProduct && (
            <View style={styles.selectedProduct}>
              <Ionicons name="checkmark-circle" size={17} color={Colors.primaryGreen} />
              <Text style={styles.selectedText}>{selectedProduct.name}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSelectedProductId('');
                  setSearch('');
                }}
              >
                <Text style={styles.changeText}>Change</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Heat *</Text>
            <View style={styles.chipRow}>
              {SPICE_OPTIONS.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={spiceLevel === option}
                  onPress={() => setSpiceLevel(option)}
                />
              ))}
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Tanginess *</Text>
            <View style={styles.chipRow}>
              {TANG_OPTIONS.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={tanginess === option}
                  onPress={() => setTanginess(option)}
                />
              ))}
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Oil base *</Text>
            <View style={styles.chipRow}>
              {OIL_OPTIONS.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={oilBase === option}
                  onPress={() => setOilBase(option)}
                />
              ))}
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Hero ingredient tags * (comma separated)</Text>
            <TextInput
              value={heroIngredients}
              onChangeText={setHeroIngredients}
              placeholder="e.g. mango, garlic"
              placeholderTextColor={Colors.muted}
              style={styles.input}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Garlic</Text>
            <View style={styles.chipRow}>
              <ChoiceChip
                label="Contains garlic"
                selected={containsGarlic}
                onPress={() => setContainsGarlic(true)}
              />
              <ChoiceChip
                label="No garlic"
                selected={!containsGarlic}
                onPress={() => setContainsGarlic(false)}
              />
            </View>
          </View>

          <Button
            title={saving ? 'Submitting...' : 'Submit for approval'}
            fullWidth
            onPress={() => void handleSubmit()}
          />

          <Text style={styles.sectionTitle}>Your submissions</Text>
          {submissions.length === 0 ? (
            <Text style={styles.emptyText}>No taste submissions yet.</Text>
          ) : (
            submissions.map((submission) => (
              <View key={submission.id} style={styles.submissionCard}>
                <View style={styles.submissionHead}>
                  <Text style={styles.submissionName}>{submission.productName}</Text>
                  <StatusBadge
                    label={submission.status.toUpperCase()}
                    tone={
                      submission.status === 'Approved'
                        ? 'green'
                        : submission.status === 'Rejected'
                          ? 'red'
                          : 'amber'
                    }
                  />
                </View>
                <Text style={styles.submissionDetail}>
                  {submission.attributes.spiceLevel} · {submission.attributes.tanginess} ·{' '}
                  {submission.attributes.oilBase} · {submission.attributes.heroIngredients.join(', ')}
                </Text>
                {submission.reviewNote ? (
                  <Text style={styles.submissionNote}>Review note: {submission.reviewNote}</Text>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

function ChoiceChip(props: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      style={[styles.chip, props.selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, props.selected && styles.chipTextSelected]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { padding: 18, paddingBottom: 36 },
  center: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontFamily: Fonts.serif, fontSize: 25, lineHeight: 30, color: Colors.ink },
  body: {
    marginTop: 6,
    marginBottom: 16,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Colors.muted,
  },
  error: {
    marginBottom: 12,
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: '#FCE8E5',
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.chiliRedDark,
  },
  field: { marginBottom: 15 },
  label: { marginBottom: 7, fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  productOptions: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
  },
  productOption: {
    minHeight: 42,
    paddingHorizontal: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink },
  selectedProduct: {
    marginTop: -7,
    marginBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  selectedText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  changeText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.pill,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: { borderColor: Colors.primaryGreen, backgroundColor: Colors.paleGreen },
  chipText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.ink },
  chipTextSelected: { fontFamily: Fonts.sansBold, color: Colors.primaryGreen },
  sectionTitle: {
    marginTop: 25,
    marginBottom: 10,
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: Colors.ink,
  },
  emptyText: { padding: 10, fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  submissionCard: {
    marginBottom: 9,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
  },
  submissionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  submissionName: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  submissionDetail: {
    marginTop: 6,
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 16,
    color: Colors.muted,
  },
  submissionNote: {
    marginTop: 5,
    fontFamily: Fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: Colors.chiliRedDark,
  },
});
