// Pages: send signed-out users to the sign-in page. (The real checks are on the server, PR-7.)
export default defineNuxtRouteMiddleware(async (to) => {
  const { loggedIn } = useUserSession()
  if (!loggedIn.value && to.path !== '/login') return navigateTo('/login')
})
