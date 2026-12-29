// 微信端按胶囊实际位置留出导航栏，H5 使用普通标题栏。
export function navigationStyle() {
  // #ifdef MP-WEIXIN
  const menu = uni.getMenuButtonBoundingClientRect()
  if (menu && menu.height > 0) {
    return { paddingTop: menu.top + 'px', height: menu.height + 'px' }
  }
  // #endif
  return { paddingTop: '12px', height: '36px' }
}
