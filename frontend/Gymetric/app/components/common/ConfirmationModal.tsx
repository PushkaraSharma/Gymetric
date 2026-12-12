import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '@/theme/context';
import { Trash2, AlertTriangle } from 'lucide-react-native';
import { Button } from '../Button';
import { hapticsError, hapticsHeavy } from '@/utils/haptics';
import { AppSheet } from './AppSheet';

interface ConfirmationModalProps {
    visible: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    loading?: boolean;
    children?: React.ReactNode;
    // Overrides the variant's default icon (a bin for danger), e.g. a log-out arrow.
    icon?: React.ComponentType<{ size: number; color: string }>;
}

/** Confirmation as a bottom sheet with a blurred backdrop. */
export function ConfirmationModal({
    visible,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'danger',
    loading = false,
    children,
    icon: CustomIcon,
}: ConfirmationModalProps) {
    const { theme, isDark } = useAppTheme();
    const styles = getStyles(theme, isDark, variant);
    const accent = variant === 'info' ? theme.colors.primary : variant === 'warning' ? theme.colors.warning : theme.colors.error;

    const getIcon = () => {
        if (CustomIcon) return <CustomIcon size={28} color={accent} />;
        return variant === 'danger' ? <Trash2 size={28} color={accent} /> : <AlertTriangle size={28} color={accent} />;
    };

    return (
        <AppSheet visible={visible} onClose={onClose} dismissible={!loading}>
            <View style={styles.header}>
                <View style={styles.iconContainer}>{getIcon()}</View>
            </View>

            <View style={styles.body}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.message}>{message}</Text>
                {children && <View style={styles.customContent}>{children}</View>}
            </View>

            <View style={styles.actions}>
                <Button title={cancelText} onPress={onClose} variant="tonal" style={styles.actionBtn} disabled={loading} />
                <Button
                    title={confirmText}
                    onPress={() => {
                        variant === 'danger' ? hapticsHeavy() : hapticsError();
                        onConfirm();
                    }}
                    variant="primary"
                    style={StyleSheet.flatten([styles.actionBtn, variant !== 'info' ? { backgroundColor: accent } : {}])}
                    loading={loading}
                />
            </View>
        </AppSheet>
    );
}

const getStyles = (theme: any, isDark: boolean, variant: string) => StyleSheet.create({
    header: {
        paddingTop: theme.spacing.sm,
        alignItems: 'center',
        marginBottom: 16,
    },
    iconContainer: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: variant === 'info'
            ? theme.colors.primaryBackground
            : variant === 'warning'
                ? theme.colors.warningBackground
                : (isDark ? '#EF444420' : '#FEE2E2'),
        justifyContent: 'center',
        alignItems: 'center',
    },
    body: {
        alignItems: 'center',
        marginBottom: 24,
    },
    title: {
        fontSize: 20,
        fontWeight: theme.typography.bold,
        color: theme.colors.text,
        marginBottom: 8,
        textAlign: 'center',
    },
    message: {
        fontSize: 15,
        color: theme.colors.textDim,
        textAlign: 'center',
        lineHeight: 22,
    },
    customContent: {
        width: '100%',
        marginTop: 16,
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
    },
    actionBtn: {
        flex: 1,
    },
});
