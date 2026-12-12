import React from 'react';
import { ViewStyle } from 'react-native';
import { useAppTheme } from '@/theme/context';
import { Text } from './Text';
import { Button } from './Button';
import { Ionicons } from '@expo/vector-icons';
import { ThemedStyle } from '@/theme/types';
import { AppSheet } from './common/AppSheet';

interface ImagePickerSheetProps {
    isVisible: boolean;
    onSelect: (type: 'camera' | 'gallery') => void;
    setIsVisible: (isVisible: boolean) => void;
}

export const ImagePickerSheet = ({ isVisible, onSelect, setIsVisible }: ImagePickerSheetProps) => {
    const { themed, theme: { colors, spacing } } = useAppTheme();

    return (
        <AppSheet visible={isVisible} onClose={() => setIsVisible(false)}>
            <Text preset="subheading" weight="bold" style={{ marginBottom: spacing.xs, textAlign: 'center' }}>
                Select Photo
            </Text>
            <Text style={{ marginBottom: spacing.lg, color: colors.textDim, textAlign: 'center' }}>
                Choose an option to upload your photo
            </Text>
            <Button
                title="Take Photo"
                variant="tonal"
                style={themed($optionButton)}
                onPress={() => onSelect('camera')}
                LeftAccessory={({ style }) => (
                    <Ionicons name="camera-outline" size={22} color={colors.primary} style={[style, { marginRight: spacing.sm }]} />
                )}
            />
            <Button
                title="Choose from Gallery"
                variant="tonal"
                style={[themed($optionButton), { marginTop: spacing.sm }]}
                onPress={() => onSelect('gallery')}
                LeftAccessory={({ style }) => (
                    <Ionicons name="images-outline" size={22} color={colors.primary} style={[style, { marginRight: spacing.sm }]} />
                )}
            />
        </AppSheet>
    );
};

const $optionButton: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    justifyContent: 'flex-start',
    paddingHorizontal: spacing.lg,
    height: 56,
    borderRadius: 16,
});
