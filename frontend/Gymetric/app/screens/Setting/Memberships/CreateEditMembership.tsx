import { Platform, Pressable, ScrollView, StyleSheet, View, ViewStyle, Alert } from 'react-native'
import React, { useRef, useState } from 'react'
import { CustomModal } from '@/components/CustomModal'
import { Screen } from '@/components/Screen'
import { $styles } from '@/theme/styles'
import { Header } from '@/components/Header'
import { Button } from '@/components/Button'
import { Ionicons } from '@expo/vector-icons'
import { TextField } from '@/components/TextField'
import { useAppDispatch, useAppSelector } from '@/redux/Hooks'
import { selectLoading, setLoading } from '@/redux/state/GymStates'
import { ThemedStyle } from '@/theme/types'
import { useAppTheme } from '@/theme/context'
import { api } from '@/services/Api'
import Toast from 'react-native-toast-message'
import { goBack } from '@/navigators/navigationUtilities'
import { incrementActionAndReview } from '@/services/storeReviewService'
import { trackEvent, AnalyticsEvents } from '@/services/analyticsService'
import { Switch } from '@/components/Toggle/Switch'
import { Checkbox } from '@/components/Toggle/Checkbox'
import { Text } from '@/components/Text'
import { Radio } from '@/components/Toggle/Radio'

type MembershipType = {
  planName: string,
  description: string,
  price: string,
  isTrial: boolean,
  active: boolean,
  planType: 'indivisual' | 'couple' | 'group',
  membersAllowed: number,
  index: number
}

const CreateEditMembership = ({ navigation, route }: any) => {
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const dispatch = useAppDispatch();
  const membership = route?.params?.membership;
  const loading = useAppSelector(selectLoading);
  const [form, setForm] = useState<MembershipType>({ planName: membership?.planName ?? '', description: membership?.description ?? '', price: membership?.price ? membership?.price.toString() : '', isTrial: membership?.isTrial ?? false, active: membership?.active ?? true, planType: membership?.planType ?? 'indivisual', membersAllowed: membership?.membersAllowed ?? 1, index: membership?.index ?? 0 });
  const [duration, setDuration] = useState<string>((membership?.durationInDays || membership?.durationInMonths || 1).toString());
  const [durationType, setDurationType] = useState<'Months' | 'Days'>(membership?.durationInDays ? 'Days' : 'Months');
  const [isDeleteModalVisible, setDeleteModalVisible] = useState(false);

  const descRef = useRef<any>(null);
  const priceRef = useRef<any>(null);
  const durationRef = useRef<any>(null);
  const indexRef = useRef<any>(null);
  const membersAllowedRef = useRef<any>(null);

  const handleForm = (field: string, value: any) => {
    setForm(prev => {
      const updated = { ...prev, [field]: value };
      if (field === 'planType' && value !== 'group') {
        updated.membersAllowed = value === 'indivisual' ? 1 : 2;
      }
      return updated;
    });
  };
  const validate = () => {
    let msg = '';
    const days = Number(duration);
    const price = Number(form.price);
    if (!form.planName.trim()) msg = 'Enter a name for the plan';
    else if (form.price.trim() === '' || !Number.isFinite(price) || price < 0 || (price === 0 && !form.isTrial)) msg = 'Enter the plan price';
    else if (!Number.isInteger(days) || days < 1) msg = `Enter how many ${durationType.toLowerCase()} the plan lasts`;
    else if (form.planType === 'group' && form.membersAllowed <= 1) msg = 'Please enter more than 1 person for group plan';
    if (msg) {
      Toast.show({ type: 'error', text1: msg });
      return false;
    }
    return true;

  }

  const createOrUpdate = async () => {
    if (!validate()) return;
    const body: any = { ...form, planName: form.planName.trim(), price: Number(form.price), durationInDays: durationType === 'Days' ? Number(duration) : 0, durationInMonths: durationType === 'Months' ? Number(duration) : 0 };
    if (membership) body['id'] = membership?._id;
    dispatch(setLoading({ loading: true }));
    const response = membership ? await api.updateMembership(body) : await api.createMembership(body);
    if (response.kind === 'ok') {
      api.gymInfo();
      Toast.show({ type: 'success', text1: `Membership ${membership ? 'updated' : 'created'} successfully` });
      if (!membership) {
        trackEvent(AnalyticsEvents.MEMBERSHIP_PLAN_CREATED);
        incrementActionAndReview();
      }
      goBack();
    }
    dispatch(setLoading({ loading: false }));
  };

  return (
    <Screen
      preset="fixed"
      contentContainerStyle={[$styles.flex1]}
      safeAreaEdges={["bottom"]}
    >
      <Header
        title={`${membership ? 'Update' : 'Create'} Membership`}
        backgroundColor={colors.surface}
        leftIcon="caretLeft"
        onLeftPress={goBack}
        safeAreaTop={true}
        RightActionComponent={membership ? <Ionicons name="trash-outline" size={24} color={colors.error} style={{ marginRight: 10 }} onPress={() => setDeleteModalVisible(true)} /> : undefined}
      />
      <View style={{ flex: 1 }}>
        <ScrollView style={{ paddingHorizontal: 15, paddingTop: 10 }}>
          <TextField
            value={form.planName}
            onChangeText={(val) => { handleForm('planName', val) }}
            containerStyle={themed($textField)}
            autoCapitalize="words"
            autoCorrect={false}
            label="Plan Name"
            placeholder="Membership Name (e.g. Pro Annual)"
            returnKeyType="next"
            onSubmitEditing={() => descRef.current?.focus()}
          />
          <TextField
            ref={descRef}
            value={form.description}
            onChangeText={(val) => { handleForm('description', val) }}
            containerStyle={themed($textField)}
            autoCorrect={false}
            placeholder="Description (Optional)"
            multiline
            returnKeyType="next"
            blurOnSubmit={false}
          />
          <View style={{ marginBottom: 20 }}>
            <Text style={themed($label)}>Plan Type</Text>
            <View style={[$styles.flexRow]}>
              {
                // planType keeps the stored 'indivisual' spelling; only the label is corrected.
                ([['indivisual', 'Individual'], ['couple', 'Couple'], ['group', 'Group']] as const).map(([type, label]) => (
                  <Pressable key={type} style={{ flexDirection: 'row', alignItems: 'center' }} onPress={() => { handleForm('planType', type) }}>
                    <Radio value={form.planType === type} onValueChange={(val) => { val && handleForm('planType', type) }} />
                    <Text style={{ marginLeft: 5 }}>{label}</Text>
                  </Pressable>
                ))
              }
            </View>
            {form.planType === 'group' &&
              <TextField
                ref={membersAllowedRef}
                value={form.membersAllowed.toString()}
                onChangeText={(val) => { handleForm('membersAllowed', Number(val)) }}
                containerStyle={[{ marginTop: 15 }]}
                autoCorrect={false}
                keyboardType='number-pad'
                placeholder="Enter maximum allowed members"
                returnKeyType="next"
                onSubmitEditing={() => priceRef.current?.focus()}
              />
            }
          </View>
          <TextField
            ref={priceRef}
            value={form.price}
            onChangeText={(val) => { handleForm('price', val.replace(/[^\d.]/g, '')) }}
            containerStyle={themed($textField)}
            autoCorrect={false}
            keyboardType='number-pad'
            label="Price"
            placeholder="0.00"
            returnKeyType="next"
            onSubmitEditing={() => durationRef.current?.focus()}
            LeftAccessory={() => <Text style={{ alignSelf: 'center', color: colors.textDim }} size='md'>₹</Text>}
          />
          <View style={[themed($card), { padding: spacing.md, paddingHorizontal: 0 }]}>
            <View style={[$styles.flexRow, { paddingHorizontal: spacing.md, borderBottomWidth: 1, paddingBottom: 10, borderColor: colors.border }]}>
              <Text>Is it a Trial ?</Text>
              <Switch value={form.isTrial} onPress={() => handleForm('isTrial', !form.isTrial)} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingTop: 10 }}>
              <Checkbox value={form.active} onPress={() => { handleForm('active', !form.active) }} />
              <Text style={{ marginLeft: 15 }}>Active Status</Text>
            </View>
          </View>
          <View style={{ marginTop: 5, marginBottom: 15 }}>
            <Text style={themed($label)}>Duration Settings</Text>
            <View style={[$styles.flexRow, { backgroundColor: colors.surface, padding: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.border }]}>
              {['Months', 'Days'].map((type: string, index: number) => (
                <Pressable key={index} style={{ width: '48%', alignItems: 'center', padding: 8, backgroundColor: type === durationType ? colors.tint : colors.surface, borderRadius: 8 }} onPress={() => { setDurationType(type as 'Months') }}>
                  <Text weight='medium' style={{ color: type === durationType ? colors.surface : colors.textDim }}>{type}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <TextField
            ref={durationRef}
            value={duration}
            onChangeText={setDuration}
            containerStyle={themed($textField)}
            autoCorrect={false}
            keyboardType='number-pad'
            placeholder="Enter duration length (e.g. 12)"
            returnKeyType="next"
            onSubmitEditing={() => indexRef.current?.focus()}
          />
          {/* <TextField
            ref={indexRef}
            label='Order Index'
            value={form.index.toString()}
            onChangeText={(val) => { handleForm('index', Number(val)) }}
            containerStyle={themed($textField)}
            autoCorrect={false}
            keyboardType='number-pad'
            placeholder="Enter index for sort order"
            returnKeyType="done"
            onSubmitEditing={createOrUpdate}
          /> */}
        </ScrollView>
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, padding: 15, borderColor: colors.border }}>
          <Button title={loading ? `${membership ? 'Updating...' : 'Creating'}` : `${membership ? 'Update' : 'Create'} Membership`} variant="primary" LeftAccessory={() => <Ionicons name='save' size={20} color={colors.white} style={{ marginRight: 10 }} />} onPress={createOrUpdate} />
        </View>
      </View>
      <CustomModal
        visible={isDeleteModalVisible}
        title="Delete plan"
        message={`Delete ${membership?.planName ?? 'this plan'}? If any client has bought it, it's switched off instead, so their memberships stay as they are.`}
        confirmText="Delete"
        cancelText="Cancel"
        type="destructive"
        onCancel={() => setDeleteModalVisible(false)}
        onConfirm={async () => {
          setDeleteModalVisible(false);
          dispatch(setLoading({ loading: true }));
          const response = await api.deleteMembership(membership._id);
          if (response.kind === 'ok') {
            api.gymInfo();
            // The server keeps (and switches off) a plan that clients bought; it's then still in the list.
            const kept = Array.isArray(response.data) && response.data.some((p: any) => p._id === membership._id);
            Toast.show({ type: 'success', text1: kept ? 'Plan switched off' : 'Plan deleted', text2: kept ? 'Clients on it keep their memberships.' : undefined });
            goBack();
          }
          dispatch(setLoading({ loading: false }));
        }}
      />
    </Screen>
  )
}

export default CreateEditMembership

const styles = StyleSheet.create({})

const $textField: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  marginBottom: spacing.lg,
})

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  marginBottom: spacing.md,
  borderWidth: 1,
  borderColor: colors.border,
})

const $label: ThemedStyle<ViewStyle> = ({ colors, spacing, typography }) => ({
  fontSize: typography.s,
  color: colors.textDim,
  marginBottom: spacing.xs,
  fontWeight: typography.medium,
})