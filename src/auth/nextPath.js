// Where a signed-in user belongs: onboarding until niche and goal are saved.
export function nextPath(user) {
  return user?.niche && user?.goal ? '/home' : '/onboarding'
}
