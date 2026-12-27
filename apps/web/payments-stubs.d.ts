// Type declarations for payments module (community build stubs)
declare module '@payments/web/components/PurchaseModal' {
  const PurchaseModal: React.ComponentType<any>
  export { PurchaseModal }
}

declare module '@payments/web/components/PaymentsTab' {
  const PaymentsTab: React.ComponentType<any>
  export { PaymentsTab }
}

declare module '@payments/web/components/PricingFields' {
  const PricingFields: React.ComponentType<any>
  export { PricingFields }
}

declare module '@payments/web/checkout' {
  export function createCheckoutHandler(...args: any[]): any
}

declare module '@payments/messages/*' {
  const messages: Record<string, unknown>
  export default messages
}
