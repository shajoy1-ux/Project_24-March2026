'use client'

import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react'
import { INITIAL_REQUESTS, INITIAL_BIDS, SELLERS } from '@/lib/data'
import { supabase } from '@/lib/supabase'

const AppContext = createContext(null)

const lsGet = (key, fallback) => {
  if (typeof window === 'undefined') return fallback
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback }
  catch { return fallback }
}
const lsSet = (key, val) => {
  if (typeof window === 'undefined') return
  try { localStorage.setItem(key, JSON.stringify(val)) } catch {}
}

export function AppProvider({ children }) {
  const [user, setUser]                   = useState(null)
  const [requests, setRequests]           = useState(INITIAL_REQUESTS)
  const [bids, setBids]                   = useState(INITIAL_BIDS)
  const [pendingBid, setPendingBid]       = useState(null)
  const [toast, setToast]                 = useState({ msg: '', on: false })
  const [sellerApplications, setSellerApplications] = useState([])
  const [ratings, setRatings]             = useState([])
  const [messages, setMessages]           = useState({})
  const [paymentIntents, setPaymentIntents] = useState([])
  const [verifiedSellerEmails, setVerifiedSellerEmails] = useState([])
  const [hydrated, setHydrated]           = useState(false)
  // Realtime unread count augmentation (checklist #8)
  const [realtimeNewBids, setRealtimeNewBids] = useState(0)
  const hydratedRef                       = useRef(false)

  // Hydrate from localStorage (client-only)
  useEffect(() => {
    if (hydratedRef.current) return
    hydratedRef.current = true
    const savedUser     = lsGet('wantd_user', null)
    const savedReqs     = lsGet('wantd_requests', null)
    const savedBids     = lsGet('wantd_bids', null)
    const savedApps     = lsGet('wantd_seller_apps', [])
    const savedRatings  = lsGet('wantd_ratings', [])
    // FIX MED-02: DO NOT persist messages or payments in localStorage
    const savedVerified = lsGet('wantd_verified_sellers', [])
    if (savedUser)    setUser(savedUser)
    if (savedReqs)    setRequests(savedReqs)
    if (savedBids)    setBids(savedBids)
    setSellerApplications(savedApps)
    setRatings(savedRatings)
    setVerifiedSellerEmails(savedVerified)
    setHydrated(true)
  }, [])

  useEffect(() => { if (hydratedRef.current) lsSet('wantd_user', user) }, [user])
  useEffect(() => { if (hydratedRef.current) lsSet('wantd_requests', requests) }, [requests])
  useEffect(() => { if (hydratedRef.current) lsSet('wantd_bids', bids) }, [bids])
  useEffect(() => { if (hydratedRef.current) lsSet('wantd_seller_apps', sellerApplications) }, [sellerApplications])
  useEffect(() => { if (hydratedRef.current) lsSet('wantd_ratings', ratings) }, [ratings])
  useEffect(() => { if (hydratedRef.current) lsSet('wantd_verified_sellers', verifiedSellerEmails) }, [verifiedSellerEmails])

  // ── Supabase Realtime: notification bell (checklist #8) ─────────────────────
  // Subscribes to INSERT on wantd_bids and increments realtimeNewBids
  // when a new bid arrives for one of the buyer's open requests.
  // Fails silently if Supabase is not configured.
  useEffect(() => {
    if (!supabase || !user?.email || user.role !== 'buyer') return

    const myReqIds = requests
      .filter(r => r._buyerId === user.email && r.status === 'open')
      .map(r => String(r.id))

    if (!myReqIds.length) return

    const channel = supabase
      .channel(`buyer-bids-${user.email.replace(/[^a-z0-9]/gi, '_')}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'wantd_bids' },
        (payload) => {
          const reqId = String(payload.new?.request_id)
          if (myReqIds.includes(reqId)) {
            setRealtimeNewBids(c => c + 1)
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [user?.email, user?.role, requests])

  const showToast = useCallback((msg) => {
    setToast({ msg, on: true })
    setTimeout(() => setToast({ msg: '', on: false }), 2800)
  }, [])

  const login = useCallback((profile) => {
    setUser(profile)
    setRealtimeNewBids(0)
    showToast(`Welcome back, ${profile.name?.split(' ')[0]}! 🎉`)
  }, [showToast])

  const logout = useCallback(() => {
    setUser(null)
    setRealtimeNewBids(0)
    lsSet('wantd_user', null)
    showToast('Signed out. See you soon!')
  }, [showToast])

  const onPost = useCallback((form, currentUser) => {
    const u = currentUser
    // FIX MED-08: enforce budget cap
    const budget = Math.min(parseInt(form.budget), 10_000_000)
    const newReq = {
      id: Date.now(),
      title: form.title.trim().slice(0, 120),
      cat: form.cat,
      desc: form.desc.trim().slice(0, 600),
      budget,
      area: form.area,
      cond: form.cond,
      bids: 0,
      status: 'open',
      urgent: form.urgent,
      _new: true,
      _mine: true,
      _buyerId: u?.email || null,
      createdAt: new Date().toISOString(),
      trending: false,
    }
    setRequests((p) => [newReq, ...p])

    // AI Seller Matching: fire and forget (checklist #10)
    // Logs scores to Supabase seller_match_scores table
    fetch('/api/ai/seller-match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reqId: newReq.id,
        title: form.title,
        category: form.cat,
        area: form.area,
        budget,
        condition: form.cond,
        sellers: SELLERS,
      }),
    }).catch(() => {})  // graceful degradation (checklist #13)

    const matched = SELLERS.filter(() => Math.random() > 0.45).slice(0, 3)
    setTimeout(() => { showToast(`⚡ ${matched.length} sellers notified about your request!`) }, 900)
    return newReq
  }, [showToast])

  const onAcceptBid = useCallback((bidId, reqId) => {
    setBids((prev) => {
      const updated = { ...prev }
      if (updated[reqId]) {
        updated[reqId] = updated[reqId].map((b) => ({
          ...b, status: b.id === bidId ? 'accepted' : b.status,
        }))
      }
      return updated
    })
    setRequests((prev) => prev.map((r) => (r.id === reqId ? { ...r, status: 'accepted' } : r)))
    showToast('🎉 Deal accepted! Chat with the seller on WhatsApp.')
  }, [showToast])

  const onSubmitBid = useCallback((form, req, currentUser) => {
    if (!req || !currentUser) return
    const u = currentUser

    // FIX MED-07: prevent self-bidding
    if (req._buyerId && req._buyerId === u.email) {
      showToast('⚠️ You cannot submit a bid on your own request.')
      return null
    }

    const newBid = {
      id: `b_${Date.now()}`,
      seller: u?.sellerProfile || SELLERS[0],
      sellerId: u?.sellerId,
      sellerEmail: u?.email,
      price: parseInt(form.price),
      del: form.del.trim().slice(0, 60),
      warranty: (form.warranty || 'As described').slice(0, 100),
      cond: form.cond,
      msg: form.msg.trim().slice(0, 500),
      location: form.location || u?.sellerProfile?.area || '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    }
    setBids((prev) => ({ ...prev, [req.id]: [...(prev[req.id] || []), newBid] }))
    setRequests((prev) => prev.map((r) => (r.id === req.id ? { ...r, bids: r.bids + 1 } : r)))

    // In-app message
    if (req._buyerId) {
      const convKey = `${req.id}_${u?.email || u?.sellerId}`
      const sysMsg = {
        id: `sys_${Date.now()}`,
        wantId: req.id, convKey,
        senderId: 'system', senderName: 'wantd.in', senderRole: 'system',
        receiverId: req._buyerId,
        body: `${u?.sellerProfile?.name || u?.name || 'A seller'} submitted an offer of ₹${parseInt(form.price).toLocaleString('en-IN')} for your want.`,
        read: false, createdAt: new Date().toISOString(), type: 'system',
        buyerId: req._buyerId, sellerId: u?.email || u?.sellerId,
      }
      setMessages((prev) => ({ ...prev, [convKey]: [...(prev[convKey] || []), sysMsg] }))

      // Email notification via Resend (checklist #7) — fire and forget
      fetch('/api/notify-bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerEmail: req._buyerId,
          buyerName:  req._buyerName  || null,
          sellerName: u?.sellerProfile?.name || u?.name || 'A seller',
          reqTitle:   req.title,
          offerPrice: parseInt(form.price),
          reqId:      req.id,
        }),
      }).catch(() => {})  // graceful degradation (checklist #13)
    }

    showToast('🎯 Offer submitted successfully!')
    return newBid
  }, [showToast])

  const onCloseWant = useCallback((reqId, { didBuy, sellerId, stars, review, reason, winningPrice }, currentBids) => {
    const winBid = currentBids?.find(b =>
      sellerId && (String(b.seller?.id) === String(sellerId) || b.sellerEmail === sellerId)
    )
    const resolvedPrice = winningPrice || (didBuy && winBid ? winBid.price : null)

    setRequests((prev) => prev.map((r) =>
      r.id === reqId
        ? { ...r, status: 'closed', closedAt: new Date().toISOString(),
            closedReason: didBuy ? 'bought' : (reason || 'other'),
            winningSellerId: sellerId || null,
            winningPrice: resolvedPrice }
        : r
    ))
    if (didBuy && sellerId && stars) {
      setRatings((prev) => [...prev, {
        id: `r_${Date.now()}`, reqId, stars: parseInt(stars),
        review: (review || '').slice(0, 150), createdAt: new Date().toISOString(), sellerId,
      }])
    }

    // Write deal to Supabase deals table (checklist #3) — fire and forget
    fetch('/api/deals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reqId,
        sellerId:     sellerId || null,
        buyerId:      null,  // filled in by server once real auth is in place
        winningPrice: resolvedPrice,
        closedReason: didBuy ? 'bought' : (reason || 'other'),
        stars:        didBuy ? stars : null,
        review:       didBuy ? review : null,
      }),
    }).catch(() => {})  // graceful degradation (checklist #13)

    showToast('✅ Request closed.')
  }, [showToast])

  const onApplyAsSeller = useCallback((form, currentUser) => {
    const app = {
      id: `app_${Date.now()}`,
      userId: currentUser?.email,
      ...form,
      status: 'pending',
      createdAt: new Date().toISOString(),
    }
    setSellerApplications((prev) => [...prev.filter(a => a.userId !== currentUser?.email), app])
    showToast("📋 Application submitted! We'll review within 24–48 hours.")
    return app
  }, [showToast])

  // FIX CRIT-05: onDemoApproveSeller REMOVED from context value entirely.
  // Seller approval must only happen via admin backend (Supabase/server-side).

  const getMySellerApplication = useCallback((email) =>
    sellerApplications.find(a => a.userId === email) || null
  , [sellerApplications])

  const isVerifiedSeller = useCallback((email) =>
    verifiedSellerEmails.includes(email)
  , [verifiedSellerEmails])

  const onCreatePaymentIntent = useCallback((reqId, sellerId, sellerInfo, currentUser) => {
    const intent = {
      id: `pi_${Date.now()}`, reqId, sellerId,
      buyerId: currentUser?.email, sellerInfo,
      amount: 500, status: 'pending',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    }
    setPaymentIntents((prev) => [
      ...prev.filter(p => !(p.reqId === reqId && p.sellerId === sellerId)), intent
    ])
    return intent
  }, [])

  const onConfirmPayment = useCallback((intentId) => {
    setPaymentIntents((prev) => prev.map(p =>
      p.id === intentId ? { ...p, status: 'paid', paidAt: new Date().toISOString() } : p
    ))
    showToast("✅ Payment confirmed! Seller's contact is now revealed.")
    return true
  }, [showToast])

  const onConfirmDealClosed = useCallback((intentId, didClose) => {
    setPaymentIntents((prev) => prev.map(p =>
      p.id === intentId ? { ...p, status: didClose ? 'captured' : 'refunded',
        resolvedAt: new Date().toISOString() } : p
    ))
    showToast(didClose ? '🎉 Deal confirmed! ₹500 captured as platform fee.' : '💸 ₹500 refund initiated — 5–7 business days.')
  }, [showToast])

  const onSendMessage = useCallback((convKey, body, senderRole, receiverId, wantId, buyerId, sellerId, currentUser) => {
    const u = currentUser
    const msg = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      wantId, convKey,
      senderId: u?.email || String(u?.sellerId) || 'unknown',
      senderName: u?.sellerProfile?.name || u?.name || 'User',
      senderRole, receiverId,
      body: body.trim().slice(0, 800),
      read: false, createdAt: new Date().toISOString(),
      type: 'message', buyerId, sellerId,
    }
    setMessages((prev) => ({ ...prev, [convKey]: [...(prev[convKey] || []), msg] }))
    return msg
  }, [])

  const onMarkMessagesRead = useCallback((convKey, myId) => {
    setMessages((prev) => {
      const conv = prev[convKey]
      if (!conv) return prev
      return { ...prev, [convKey]: conv.map(m => m.receiverId === myId ? { ...m, read: true } : m) }
    })
  }, [])

  const getUnreadCount = useCallback((myId) => {
    if (!myId) return 0
    const inMemory = Object.values(messages).flat()
      .filter(m => !m.read && m.receiverId === myId && m.type !== 'system').length
    // Add realtime new bids for buyer (checklist #8)
    return inMemory + realtimeNewBids
  }, [messages, realtimeNewBids])

  const getSellerRating = useCallback((sellerIdOrEmail) => {
    const sellerRatings = ratings.filter(r => r.sellerId === String(sellerIdOrEmail))
    if (!sellerRatings.length) return null
    const avg = sellerRatings.reduce((s, r) => s + r.stars, 0) / sellerRatings.length
    return { avg: Math.round(avg * 10) / 10, count: sellerRatings.length }
  }, [ratings])

  const allRequests = useMemo(() => {
    if (!user || user.role !== 'buyer') return requests
    return requests.map(r => ({ ...r, _mine: r._mine || false }))
  }, [requests, user])

  const value = {
    user, login, logout, hydrated,
    requests: allRequests, rawRequests: requests,
    bids, setBids, pendingBid, setPendingBid,
    onPost, onAcceptBid, onSubmitBid, onCloseWant,
    onApplyAsSeller, getMySellerApplication, isVerifiedSeller,
    sellerApplications,
    onCreatePaymentIntent, onConfirmPayment, onConfirmDealClosed, paymentIntents,
    messages, onSendMessage, onMarkMessagesRead, getUnreadCount,
    ratings, getSellerRating, verifiedSellerEmails,
    toast, showToast,
    realtimeNewBids,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
