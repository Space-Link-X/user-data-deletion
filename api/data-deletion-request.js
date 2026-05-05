import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  try{
    const body=parseBody(req,res);

    const email=(body.email||"").toLowerCase().trim();
    const session=body.login_session||"";
    const token=body.verify_token||"";

    if(!email || !session || !token){
      return res.status(400).json({error:"Invalid request"});
    }

    // 🔐 session owner
    const owner = await redis.get(`session_owner:${session}`);

    if(!owner){
      return res.status(403).json({error:"Login required"});
    }

    const [customerId, ownerEmail] = String(owner).split("|");

    if(ownerEmail !== email){
      return res.status(403).json({error:"Invalid user"});
    }

    // 🔐 verify token
    const tokenOwner = await redis.get(`verify_token:${token}`);

    if(!tokenOwner || tokenOwner !== customerId){
      return res.status(403).json({error:"Invalid verification"});
    }

    await redis.del(`verify_token:${token}`);

    // mock deletion process (giữ nguyên logic bạn đang có)
    const statusId = `req_${Date.now()}`;

    await redis.set(
      `deletion:${statusId}`,
      JSON.stringify({
        email,
        customerId,
        status:"pending",
        created_at:Date.now()
      }),
      { ex:86400 }
    );

    return res.json({
      success:true,
      status_url:`/pages/data-deletion-status?id=${statusId}`
    });

  }catch(e){
    return res.status(500).json({error:"Internal server error"});
  }
}
