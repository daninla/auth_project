export abstract class ResetDelivery {
  abstract deliver(email: string, link: string): Promise<void>;
}
