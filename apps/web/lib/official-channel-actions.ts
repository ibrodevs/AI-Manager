"use server";
import { djangoFetch, DjangoError } from "@/lib/django";
import { OFFICIAL_CHANNELS, type ChannelBinding, type OfficialChannel } from "./official-channel-types";

async function mutate(provider:OfficialChannel, method:"PUT"|"DELETE", body?: object) {
  if(!Object.hasOwn(OFFICIAL_CHANNELS,provider)) return {ok:false as const,error:"Неизвестный канал."};
  try {
    return {ok:true as const,data:await djangoFetch<ChannelBinding>(`/communications/channels/${provider}/`, {
      method, body:body===undefined?undefined:JSON.stringify(body), passDetail:true,
    })};
  } catch(error) {
    return {ok:false as const,error:error instanceof DjangoError?error.message:"Не удалось изменить канал."};
  }
}

export async function connectOfficialChannel(provider:OfficialChannel, form:FormData) {
  const names=["accountId","token","verificationSecret","signingSecret","confirmationCode"];
  const entries=names.map(key=>[key,form.get(key)] as const)
    .filter((entry):entry is readonly [string,string]=>typeof entry[1]==="string" && entry[1].length>0 && entry[1].length<=800);
  return mutate(provider,"PUT",Object.fromEntries(entries));
}

export async function disconnectOfficialChannel(provider:OfficialChannel) {
  return mutate(provider,"DELETE");
}
