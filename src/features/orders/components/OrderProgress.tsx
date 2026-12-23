import { StepProgress } from "@/components/page/StepProgress";
import type { Order } from "../schemas/order.schema";
import { UTILITY_WAITING_LABEL, isUtilityOrder } from "../utils/order-mapper";
import { ORDER_STEPS, orderStepStates } from "../utils/order-timeline";

const UTILITY_STEPS = ORDER_STEPS.map((step) => (step === "Chờ thanh toán" ? UTILITY_WAITING_LABEL : step));

export function OrderProgress({ status, origin }: Pick<Order, "status" | "origin">) {
  return <StepProgress label="Tiến trình đơn hàng" steps={isUtilityOrder({ origin }) ? UTILITY_STEPS : ORDER_STEPS} states={orderStepStates(status)} />;
}
