import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const gen = () => Math.random().toString(36).slice(2,12);

export default async function handler(req,res){
  if(enableCors(req,res)) return;
  if(req.method!=="POST") return res.status(405).json({logged_in:false});

  const body=parseBody(req,res);

  let email=(body.email||"").toLowerCase().trim();
  let customerId=String(body.customer_id||"");

  // =========================================
  // 🔥 FIX: fallback mode (no liquid yet)
  // =========================================

  if(!email && body.signed_in){
    // try recover from previous session (edge case)
    const existing = body.login_session
      ? await redis.get(`session_email:${body.login_session}`)
      : null;

    if(existing){
      email = existing;
    }
  }

  // vẫn chưa có email => fail thật
  if(!body.signed_in || !email){
    return res.json({logged_in:false});
  }

  const session=gen();

  // store mapping
  await redis.set(`login_session:${email}`,session,{ex:900});
  await redis.set(`session_email:${session}`,email,{ex:900});

  return res.json({
    logged_in:true,
    email,
    customer_id:customerId || "",
    login_session:session
  });
}
