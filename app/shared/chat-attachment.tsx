import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { IMAGES } from '@/data/mock/pickleData';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { pickLocalFile, PickedLocalFile, uploadCustomerMedia } from '@/lib/supabaseStorage';
import { useAppStore } from '@/store/useAppStore';

const TYPES = [
  { key: 'Ingredient photos', icon: 'camera-outline' as const },
  { key: 'Quotation', icon: 'document-text-outline' as const },
  { key: 'Invoice', icon: 'receipt-outline' as const },
  { key: 'Quality document', icon: 'shield-checkmark-outline' as const },
];

export default function ChatAttachmentScreen() {
  const router = useRouter();
  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const sendChatMessage = useAppStore((s) => s.sendChatMessage);
  const showToast = useAppStore((s) => s.showToast);

  const [selected, setSelected] = useState('Ingredient photos');
  const [note, setNote] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedLocalFile | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedSizeLabel, setUploadedSizeLabel] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const defaultDocName =
    selected === 'Quotation'
      ? 'QT-2026-0042_Offer.pdf'
      : selected === 'Invoice'
      ? 'INV-2026-0017.pdf'
      : 'Quality_Record_LOT-MNG-032.pdf';

  const handlePickAttachment = async () => {
    const isPhoto = selected === 'Ingredient photos';
    const picked = await pickLocalFile(isPhoto ? 'image/*' : 'application/pdf,image/*');
    if (!picked) {
      showToast('File selection cancelled');
      return;
    }
    setPickedFile(picked);
    setUploading(true);
    const res = await uploadCustomerMedia({
      folder: 'chat',
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
    });
    setUploading(false);
    if (res.data) {
      setUploadedUrl(res.data.url);
      setUploadedSizeLabel(res.data.sizeLabel);
      showToast('File uploaded to secure storage');
    } else {
      setUploadedUrl(picked.previewUri);
      setUploadedSizeLabel(`${(picked.size / (1024 * 1024)).toFixed(1)} MB`);
      showToast(res.error ? `Attached locally (${res.error})` : 'File attached locally');
    }
  };

  const handleShare = async () => {
    if (uploading) {
      showToast('Please wait for upload to complete');
      return;
    }
    const isPhoto = selected === 'Ingredient photos';
    let finalUrl = uploadedUrl;
    let finalSizeLabel = uploadedSizeLabel;

    if (pickedFile && !finalUrl) {
      setUploading(true);
      const res = await uploadCustomerMedia({
        folder: 'chat',
        file: pickedFile.blob,
        fileName: pickedFile.name,
        mimeType: pickedFile.mimeType,
      });
      setUploading(false);
      if (res.data) {
        finalUrl = res.data.url;
        finalSizeLabel = res.data.sizeLabel;
      }
    }

    const docName = pickedFile?.name ?? defaultDocName;

    sendChatMessage(
      activeConversationId,
      note.trim() || (isPhoto ? 'Shared ingredient sample photos' : docName),
      isPhoto
        ? {
            attachmentType: 'photo',
            attachmentTitle: pickedFile?.name ?? 'Raw Mango sample · Lot 032',
            attachmentSubtitle: finalSizeLabel
              ? `${finalSizeLabel} · Uploaded`
              : '2.4 MB · Uploaded',
            attachmentImage: finalUrl ?? IMAGES.mango,
          }
        : {
            attachmentType: 'document',
            attachmentTitle: docName,
            attachmentSubtitle: finalSizeLabel
              ? `${finalSizeLabel} · Uploaded`
              : undefined,
            attachmentImage: finalUrl ?? undefined,
          }
    );
    showToast('Attachment shared in conversation');
    router.back();
  };

  return (
    <View style={styles.root}>
      <TopBar title="Share attachment" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.notice}>
          <Ionicons name="shield-checkmark-outline" size={18} color={Colors.primaryGreen} />
          <View style={styles.noticeCopy}>
            <Text style={styles.noticeTitle}>Permitted business attachments only</Text>
            <Text style={styles.noticeSub}>
              Files are visible only to participants authorized for this conversation.
            </Text>
          </View>
        </View>

        <View style={styles.grid}>
          {TYPES.map((t) => {
            const active = t.key === selected;
            return (
              <Pressable
                key={t.key}
                onPress={() => {
                  setSelected(t.key);
                  setPickedFile(null);
                  setUploadedUrl(null);
                  setUploadedSizeLabel(null);
                }}
                style={[styles.typeCard, active && styles.typeCardActive]}
              >
                <Ionicons
                  name={t.icon}
                  size={22}
                  color={active ? Colors.primaryGreen : Colors.muted}
                />
                <Text style={[styles.typeText, active && styles.typeTextActive]}>
                  {t.key}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selected === 'Ingredient photos' ? (
          <Pressable onPress={handlePickAttachment} style={styles.photoCard}>
            <Image
              source={{ uri: uploadedUrl ?? pickedFile?.previewUri ?? IMAGES.mango }}
              style={styles.photo}
              contentFit="cover"
            />
            <View style={styles.photoCopy}>
              <Text style={styles.demoTag}>
                {pickedFile ? 'SELECTED ATTACHMENT' : 'TAP TO CHOOSE PHOTO'}
              </Text>
              <Text style={styles.previewTitle}>
                {pickedFile?.name ?? 'Raw Mango sample · Lot 032'}
              </Text>
              <Text style={styles.previewSub}>
                {uploadedSizeLabel
                  ? `${uploadedSizeLabel} · ${uploading ? 'Uploading...' : 'Uploaded'}`
                  : '2.4 MB · Ready to upload'}
              </Text>
            </View>
          </Pressable>
        ) : (
          <Pressable onPress={handlePickAttachment} style={styles.docCard}>
            <Ionicons
              name={selected === 'Quality document' ? 'shield-checkmark-outline' : 'document-text-outline'}
              size={34}
              color={Colors.primaryGreen}
            />
            <View style={styles.docCopy}>
              <Text style={styles.previewTitle}>{pickedFile?.name ?? defaultDocName}</Text>
              <Text style={styles.previewSub}>
                {uploadedSizeLabel
                  ? `${uploadedSizeLabel} · ${uploading ? 'Uploading...' : 'Uploaded'}`
                  : 'PDF · 1.8 MB · Tap to choose file'}
              </Text>
            </View>
          </Pressable>
        )}

        <Text style={styles.label}>Add a note</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Explain what you are sharing"
          placeholderTextColor={Colors.muted}
          multiline
          style={styles.textarea}
        />

        <View style={styles.progressCard}>
          <View style={styles.progressTop}>
            <Text style={styles.progressTitle}>Upload status</Text>
            <Text style={styles.progressReady}>
              {uploading ? 'Uploading...' : uploadedUrl ? 'Uploaded' : 'Ready'}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={styles.progressFill} />
          </View>
        </View>

        <Button
          title={uploading ? 'Uploading...' : 'Share in conversation'}
          fullWidth
          onPress={handleShare}
        />

        <Text style={styles.disclaimer}>
          Sharing a document does not submit a quotation, upload an official invoice, approve quality, or update the linked purchase order.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 34 },
  notice: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.paleGreen,
    marginTop: 12,
  },
  noticeCopy: { flex: 1, gap: 2 },
  noticeTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  noticeSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, lineHeight: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 16 },
  typeCard: {
    width: '48%',
    height: 76,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  typeCardActive: {
    borderWidth: 2,
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen,
  },
  typeText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.muted },
  typeTextActive: { fontFamily: Fonts.sansBold, color: Colors.primaryGreen },
  photoCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    overflow: 'hidden',
  },
  photo: { width: '100%', height: 190 },
  photoCopy: { padding: 12, gap: 3 },
  demoTag: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.primaryGreen },
  previewTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  previewSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  docCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  docCopy: { flex: 1, gap: 4 },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.ink,
    marginTop: 16,
    marginBottom: 6,
  },
  textarea: {
    height: 82,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    padding: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  progressCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    padding: 12,
    marginVertical: 16,
  },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  progressTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.ink },
  progressReady: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  progressTrack: { height: 5, borderRadius: 3, backgroundColor: Colors.line, overflow: 'hidden' },
  progressFill: { width: '100%', height: '100%', backgroundColor: Colors.primaryGreen },
  disclaimer: {
    marginTop: 12,
    fontFamily: Fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: Colors.muted,
    textAlign: 'center',
  },
});
