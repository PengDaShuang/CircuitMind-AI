// 保持语法简洁，让旧版 Node.js 也能打印升级提示。
var version = process.versions.node.split('.').map(Number)
if (version[0] < 22 || (version[0] === 22 && version[1] < 14)) {
  console.error('当前 Node.js ' + process.version + ' 版本过低，请安装 Node.js 22.14.0 或更高版本。')
  process.exit(1)
}
