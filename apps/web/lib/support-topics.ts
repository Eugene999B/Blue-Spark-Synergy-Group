export const supportTopics={loan:"Loan enquiry",account:"My account",access:"Account activation / PIN",repayment:"Repayment & statements",other:"Other support"} as const;
export type SupportTopic=keyof typeof supportTopics;
