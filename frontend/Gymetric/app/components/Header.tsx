import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { useAppTheme } from '@/theme/context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface HeaderProps {
    title?: string;
    subTitle?: string;
    centerAction?: React.ReactNode;
    leftAction?: React.ReactNode;
    onBack?: () => void;
    rightAction?: React.ReactNode;
    showBack?: boolean;

    // Legacy support to prevent TS errors on old screens
    leftIcon?: string;
    onLeftPress?: () => void;
    backgroundColor?: string;
    /** Title, subtitle and back arrow colour, for coloured backgrounds. */
    foregroundColor?: string;
    RightActionComponent?: React.ReactNode;
    safeAreaTop?: boolean;
}

export function Header({
    title,
    subTitle,
    centerAction,
    leftAction,
    onBack,
    rightAction,
    showBack = true,
    leftIcon,
    onLeftPress,
    backgroundColor,
    foregroundColor,
    RightActionComponent,
    safeAreaTop = false,
}: HeaderProps) {
    const navigation = useNavigation();
    const { theme } = useAppTheme();
    const styles = getStyles(theme);
    const insets = useSafeAreaInsets();

    const handleBack = () => {
        if (onBack) {
            onBack();
        } else if (onLeftPress) {
            onLeftPress();
        } else if (navigation.canGoBack()) {
            navigation.goBack();
        }
    };

    const finalRightAction = rightAction || RightActionComponent;

    return (
        <View style={[backgroundColor ? { backgroundColor } : null, { paddingTop: safeAreaTop ? insets.top : 0 }]}>
            <View style={styles.header}>
                <View style={styles.left}>
                    {leftAction ? (
                        leftAction
                    ) : (showBack || leftIcon) ? (
                        <Pressable onPress={handleBack} style={styles.backBtn}>
                            <ArrowLeft size={24} color={foregroundColor ?? theme.colors.text} />
                        </Pressable>
                    ) : (
                        <View style={styles.placeholder} />
                    )}
                </View>

                <View style={styles.center}>
                    {centerAction ? (
                        centerAction
                    ) : (
                        <>
                            <Text style={[styles.headerTitle, foregroundColor ? { color: foregroundColor } : null]} numberOfLines={1}>{title}</Text>
                            {subTitle ? (
                                <Text style={[styles.headerSubtitle, foregroundColor ? { color: foregroundColor, opacity: 0.8 } : null]} numberOfLines={1}>{subTitle}</Text>
                            ) : null}
                        </>
                    )}
                </View>

                <View style={styles.right}>
                    {finalRightAction ? (
                        <View style={styles.rightAction}>
                            {finalRightAction}
                        </View>
                    ) : (
                        <View style={styles.placeholder} />
                    )}
                </View>
            </View>
        </View>
    );
}

const getStyles = (theme: any) => StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.xs,
        paddingBottom: theme.spacing.xxs,
    },
    left: {
        width: 44,
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    right: {
        minWidth: 44,
    },
    backBtn: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'flex-start',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: theme.typography.bold,
        color: theme.colors.text,
        textAlign: 'center',
    },
    headerSubtitle: {
        fontSize: 12,
        color: theme.colors.textDim,
        textAlign: 'center',
        marginTop: -2,
    },
    rightAction: {
        minWidth: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'flex-end',
    },
    placeholder: {
        width: 44,
    }
});
