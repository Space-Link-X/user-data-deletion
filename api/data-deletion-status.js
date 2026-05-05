import { enableCors } from "../lib/cors";
import { redis } from "../lib/redis";

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  const id = req.query.id || "";

  if(!id){
    return res.status(400).json({error:"Invalid request"});
  }

  const data = await redis.get(`deletion:${id}`);

  if(!data){
    return res.status(404).json({error:"Not found"});
  }

  return res.json(JSON.parse(data));
}
