import { otpRequest } from "@fourgo/core/contract";
import { sendCode } from "@fourgo/services/sms";
import { api, clientIp, parse } from "@/lib/server/http";

export const POST = api(async (req) => {
  const { phone } = await parse(req, otpRequest);
  const { provider } = await sendCode(phone, await clientIp());
  // The development provider always uses SMS_DEV_CODE; show it so demos don't need a phone.
  return { ok: true, resendIn: 30, devCode: provider === "console" ? (process.env.SMS_DEV_CODE ?? "123456") : undefined };
});
