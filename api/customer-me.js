import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const gen = () => Math.random().toString(36).slice(2,12);

export default async function handler(req,res){

  if(enableCors(req,res)) return;

  if(req.method!=="POST"){
    return res.status(405).json({logged_in:false});
  }

  const body=parseBody(req,res);

  const signedIn = body.signed_in === true;

  // normalize
  let email = (body.email || "").toLowerCase().trim();
  let customerId = String(body.customer_id || "").trim();

  // ❌ KHÔNG signed_in => reject ngay
  if(!signedIn){
    return res.json({ logged_in:false });
  }

  // ❌ thiếu identity thật => reject
  if(!email || !customerId){
    return res.json({ logged_in:false });
  }

  // 🔐 KEY THEO CUSTOMER_ID (không theo email nữa)
  const key = `login_session:${customerId}`;

  // check existing session
  let session = await redis.get(key);

  if(!session){
    session = gen();
    await redis.set(key, session, { ex: 900 }); // 15 phút
  }

  return res.json({
    logged_in: true,
    email,
    customer_id: customerId,
    login_session: session
  });
}
