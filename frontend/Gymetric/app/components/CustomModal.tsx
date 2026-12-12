import React from 'react';
import { ConfirmationModal } from './common/ConfirmationModal';

interface CustomModalProps {
    visible: boolean;
    title: string;
    message: string;
    onCancel: () => void;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    type?: 'default' | 'destructive';
}

/** Kept for existing call sites; renders the shared bottom-sheet confirmation. */
export const CustomModal = ({
    visible,
    title,
    message,
    onCancel,
    onConfirm,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    type = 'default'
}: CustomModalProps) => (
    <ConfirmationModal
        visible={visible}
        title={title}
        message={message}
        onClose={onCancel}
        onConfirm={onConfirm}
        confirmText={confirmText}
        cancelText={cancelText}
        variant={type === 'destructive' ? 'danger' : 'info'}
    />
);
