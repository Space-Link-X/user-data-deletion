<h2>Request Data Deletion</h2>

<input id="email" placeholder="Email" />
<button onclick="sendOTP()">Send OTP</button>

<input id="otp" placeholder="Enter OTP" />
<button onclick="verifyOTP()">Verify OTP</button>

<button onclick="createRequest()">Submit Request</button>

<p id="msg"></p>

<script>
const BASE = "https://project-opu5s.vercel.app";
const msg = document.getElementById("msg");

async function sendOTP() {
  msg.innerText = "Sending...";
  const res = await fetch(BASE+"/api/verify-email", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({email:email.value})
  });
  const d = await res.json();
  msg.innerText = d.error || "OTP sent to email";
}

async function verifyOTP() {
  const res = await fetch(BASE+"/api/verify-otp", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({email:email.value, otp:otp.value})
  });
  const d = await res.json();
  msg.innerText = d.error || "OTP verified";
}

async function createRequest() {
  const res = await fetch(BASE+"/api/data-deletion-request", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({email:email.value})
  });
  const d = await res.json();
  window.location.href = d.status_url;
}
</script>
