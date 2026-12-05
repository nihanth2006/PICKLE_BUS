import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { BrandMark } from './BrandMark';

interface TopBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  showCart?: boolean;
  avatarText?: string;
  onAvatarPress?: () => void;
  onSignOutPress?: () => void;
}

export function TopBar({
  title,
  showBack = false,
  onBack,
  showCart = false,
  avatarText,
  onAvatarPress,
  onSignOutPress,
}: TopBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = useAppStore((s) => s.role);
  const cart = useAppStore((s) => s.cart);
  const notifications = useAppStore((s) => s.notifications);

  const unreadCount = notifications.filter((n) => n.role === role && n.unread).length;
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const wishlistCount = useAppStore((s) => s.wishlistIds.length);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (router.canGoBack()) {
      router.back();
    }
  };

  const defaultAvatar =
    avatarText ?? (role === 'supplier' ? 'GS' : role === 'manufacturer' ? 'SL' : 'AR');

  const handleAvatar = () => {
    if (onAvatarPress) {
      onAvatarPress();
      return;
    }
    if (role === 'supplier') router.push('/supplier/profile');
    else if (role === 'manufacturer') router.push('/manufacturer/profile');
    else router.push('/customer/(tabs)/profile');
  };

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
      <View style={styles.left}>
        {showBack ? (
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={24} color={Colors.ink} />
          </Pressable>
        ) : (
          <BrandMark />
        )}
      </View>

      {title ? (
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      ) : (
        <View style={styles.spacer} />
      )}

      <View style={styles.right}>
        <Pressable
          onPress={() => router.push('/shared/notifications')}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          accessibilityLabel="Notifications"
        >
          <Ionicons name="notifications-outline" size={22} color={Colors.ink} />
          {unreadCount > 0 && <View style={styles.bellDot} />}
        </Pressable>

        {role === 'customer' && (
          <Pressable
            onPress={() => router.push('/customer/wishlist')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            accessibilityLabel="Wishlist"
          >
            <Ionicons name="heart-outline" size={22} color={Colors.ink} />
            {wishlistCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{wishlistCount}</Text>
              </View>
            )}
          </Pressable>
        )}

        {onSignOutPress ? (
          <Pressable
            onPress={onSignOutPress}
            style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
            accessibilityLabel="Sign out"
          >
            <Ionicons name="log-out-outline" size={18} color={Colors.ink} />
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        ) : showCart ? (
          <Pressable
            onPress={() => router.push('/customer/cart')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            accessibilityLabel="Cart"
          >
            <Ionicons name="cart-outline" size={22} color={Colors.ink} />
            {cartCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            )}
          </Pressable>
        ) : (
          <Pressable
            onPress={handleAvatar}
            style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
            accessibilityLabel="Account profile"
          >
            <Text style={styles.avatarText}>{defaultAvatar}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.cream,
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  left: {
    minWidth: 44,
    alignItems: 'flex-start',
  },
  spacer: {
    flex: 1,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: Colors.ink,
    marginHorizontal: 8,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pressed: {
    opacity: 0.7,
  },
  bellDot: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.chiliRed,
    borderWidth: 1.5,
    borderColor: Colors.cream,
  },
  cartBadge: {
    position: 'absolute',
    right: 2,
    top: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: Colors.chiliRed,
    borderWidth: 1.5,
    borderColor: Colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: Colors.white,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtn: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  signOutText: {
    color: Colors.ink,
    fontSize: 12,
    fontFamily: Fonts.sansMedium,
  },
  avatarText: {
    color: Colors.white,
    fontFamily: Fonts.sansBold,
    fontSize: 11,
  },
});
