import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { useAppTheme } from '@/theme/context';
import { hapticsLight } from '@/utils/haptics';

export interface ButtonProps {
    title: string;
    onPress?: () => void;
    /** `outline` renders the same as `tonal`: a light indigo fill reads as a button on white cards. */
    variant?: 'primary' | 'tonal' | 'outline' | 'ghost';
    loading?: boolean;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
    textStyle?: StyleProp<TextStyle>;
    icon?: React.ReactNode;
    LeftAccessory?: React.ComponentType<{ style: any }>;
    RightAccessory?: React.ComponentType<{ style: any }>;
}

export const tonalColors = (theme: any, isDark: boolean) => ({
    background: isDark ? 'rgba(99,102,241,0.18)' : theme.colors.palette.indigo50,
    text: isDark ? theme.colors.palette.indigo300 : theme.colors.palette.indigo600,
});

export function Button({
    title,
    onPress,
    variant = 'primary',
    loading = false,
    disabled = false,
    style,
    textStyle,
    icon,
    LeftAccessory,
    RightAccessory
}: ButtonProps) {
    const { theme, isDark } = useAppTheme();
    const styles = getStyles(theme);
    const tonal = variant === 'tonal' || variant === 'outline';
    const tone = tonalColors(theme, isDark);

    const getBackgroundColor = () => {
        if (disabled) return isDark ? theme.colors.palette.slate700 : theme.colors.palette.slate200;
        if (variant === 'primary') return theme.colors.primary;
        if (tonal) return tone.background;
        return 'transparent';
    };

    const getTextColor = () => {
        if (disabled) return theme.colors.textDim;
        if (variant === 'primary') return '#FFFFFF';
        if (tonal) return tone.text;
        return theme.colors.textDim;
    };

    return (
        <TouchableOpacity
            style={[
                styles.container,
                { backgroundColor: getBackgroundColor() },
                style,
            ]}
            onPress={() => { hapticsLight(); onPress?.(); }}
            disabled={disabled || loading}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ disabled: disabled || loading }}
        >
            {loading ? (
                <ActivityIndicator color={getTextColor()} />
            ) : (
                <>
                    {LeftAccessory && <LeftAccessory style={{ marginRight: 8 }} />}
                    {icon && <>{icon}</>}
                    <Text style={[styles.text, { color: getTextColor(), marginLeft: icon || LeftAccessory ? 8 : 0, marginRight: RightAccessory ? 8 : 0 }, textStyle]}>{title}</Text>
                    {RightAccessory && <RightAccessory style={{ marginLeft: 8 }} />}
                </>
            )}
        </TouchableOpacity>
    );
}

const getStyles = (theme: any) => StyleSheet.create({
    container: {
        flexDirection: 'row',
        height: 48,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.lg,
    },
    text: {
        fontSize: theme.typography.m,
        fontWeight: theme.typography.semiBold,
    },
});
