import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  if(req.method!=="POST"){
    return res.status(405).json({logged_in:false});
  }

  try{
    const body=parseBody(req,res);
    if(!body) return;

    const email=String(body.email || "").toLowerCase().trim();
    const session=String(body.login_session || "");

    if(!email || !session){
      return res.status(200).json({logged_in:false});
    }

    const live=await redis.get(`login_session:${email}`);

    if(!live || live!==session){
      return res.status(200).json({logged_in:false});
    }

    return res.status(200).json({
      logged_in:true,
      email,
      login_session:session
    });

  }catch(e){
    return res.status(500).json({logged_in:false});
  }
}
