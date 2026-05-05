import { enableCors } from "../lib/cors";

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  const q = req.query || {};
  const email = String(q.logged_in_customer_email || "").trim().toLowerCase();
  const customerId = String(q.logged_in_customer_id || "").trim();

  if(email && customerId){
    return res.status(200).json({
      logged_in:true,
      email,
      customer_id:customerId
    });
  }

  return res.status(200).json({ logged_in:false });
}
