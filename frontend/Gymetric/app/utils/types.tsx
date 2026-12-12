export type ClientDetailsType = {
    id?: number
    name: string,
    phoneNumber: string,
    age?: number | null,
    birthday?: Date | null,
    anniversaryDate?: Date | null,
    onboardingPurpose?: string,
    gender: string,
    profilePicture?: string,
}

type DependentType = { name: string, phoneNumber: string, gender: string, id?: number }

export type ClientOnBoardingType = {
    primaryDetails: ClientDetailsType,
    dependents: DependentType[]
    amount: number,
    // Off the plan price; the server checks bill.discount.
    discount?: number,
    amountReceived: number,
    method: string,
    // Picker state from PaymentMethodSplit; one entry means a single method.
    splits?: { method: string, amount: number }[],
    paymentReceived?: boolean,
    startDate: Date,
    paymentDate?: Date
}

export type MembershipRenewType = {
    id: number,
    amount: number,
    // Off the plan price; the server checks bill.discount.
    discount?: number,
    amountReceived: number,
    method: string,
    splits?: { method: string, amount: number }[],
    paymentReceived?: boolean,
    startDate: Date,
    paymentDate?: Date,
    dependents: DependentType[]
}

export type ClientDateType = { visible: boolean, type: 'birthday' | 'startDate' | 'anniversaryDate' };

export type STEPS = "Personal Info" | "Membership" | "Payment";

export interface ApiConfig {
    url: string
    timeout: number
}

export type BackendResponse<T> = {
    success: boolean
    data?: T
    message?: string
    error?: string
    // Set by membership and balance-collection endpoints: the payment the response created.
    paymentId?: string
}

export type ApiResult = { kind: "ok"; data: any; paymentId?: string } | { kind: "error"; message: string; status?: number }
