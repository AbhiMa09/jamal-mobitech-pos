param([uri]$Base = 'http://127.0.0.1:8797')
$ErrorActionPreference = 'Stop'
if ($Base.Scheme -ne 'http' -or !$Base.IsLoopback) {
  throw 'This test only runs against a loopback server.'
}
$url = $Base.GetLeftPart([System.UriPartial]::Authority)
$health = Invoke-RestMethod "$url/api/health"
if ($health.dbMode -ne 'pglite-local') { throw 'Expected isolated local PostgreSQL-compatible test database.' }

function Assert-Equal($Actual, $Expected, $Label) {
  if ($Actual -ne $Expected) { throw "${Label}: expected $Expected, got $Actual" }
}
function Api($Path, $Method = 'GET', $Body = $null, $Session = $script:Executive) {
  $args = @{Uri="$url$Path"; Method=$Method; WebSession=$Session; SkipHttpErrorCheck=$true}
  if ($null -ne $Body) {
    $args.Body = $Body | ConvertTo-Json -Depth 8
    $args.ContentType = 'application/json'
  }
  $response = Invoke-WebRequest @args
  @{ Status = [int]$response.StatusCode; Data = $response.Content | ConvertFrom-Json }
}
$script:Executive = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$admin = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Assert-Equal (Api /api/auth/login POST @{username='excutive';password='exu123'}).Status 200 'Executive login'
Assert-Equal (Api /api/auth/login POST @{username='admin';password='admin123'} $admin).Status 200 'Admin login'
$before = (Api /api/products).Data.products | Where-Object stock -ge 1 | Select-Object -First 1
if (!$before) { throw 'No available test product' }
$unique = [guid]::NewGuid().ToString()
$sale = @{
  clientRequestId=$unique; expectedTotal=175; amountReceived=75; customerName='Isolated checkout test'
  paymentMethod='cash'; items=@(
    @{productId=$before.id; unitSell=125; quantity=1},
    @{customName='Isolated unknown-cost repair'; unitBuy=$null; unitSell=50; quantity=1}
  )
}
$created = Api /api/bills POST $sale
Assert-Equal $created.Status 201 'Partial sale'
Assert-Equal $created.Data.bill.balanceDue 100 'Balance'
Assert-Equal $created.Data.bill.costPending $true 'Unknown cost'
$again = Api /api/bills POST $sale
Assert-Equal $again.Data.bill.billNo $created.Data.bill.billNo 'Retry uses original bill'
$after = (Api /api/products).Data.products | Where-Object id -eq $before.id
Assert-Equal $after.stock ($before.stock - 1) 'Exactly one stock deduction'
$due = (Api '/api/dues?includeExpenses=false').Data.customerDues | Where-Object itemName -eq "Balance for bill #$($created.Data.bill.billNo)"
Assert-Equal @($due).Count 1 'Exactly one linked balance'
Assert-Equal (Api "/api/dues?type=customer_due&id=$($due.id)" DELETE).Status 403 'Executive cannot delete'
$tender = @{type='customer_due'; id=$due.id; status='paid'; paymentMethod='upi'}
$settled = Api /api/dues PATCH $tender
Assert-Equal $settled.Data.billNo $created.Data.bill.billNo 'Settlement uses original bill'
Assert-Equal (Api /api/dues PATCH $tender).Data.billNo $null 'Duplicate settlement emits no bill'
$bills = (Api '/api/bills?range=all' GET $null $admin).Data.bills
$bill = $bills | Where-Object billNo -eq $created.Data.bill.billNo
Assert-Equal $bill.amountReceived 175 'Both payments recorded'
Assert-Equal $bill.balanceDue 0 'Paid balance cleared'
Assert-Equal $bill.settledPayment.amount 100 'Later payment amount'
Assert-Equal $bill.settledPayment.method 'upi' 'Later payment method'
Assert-Equal $bill.totalProfit $null 'Unknown profit omitted'
$csv = Invoke-RestMethod "$url/api/bills/export" -WebSession $admin
$exported = $csv | ConvertFrom-Csv | Where-Object 'Bill No' -eq $bill.billNo
Assert-Equal $exported.'Received (INR)' '175.00' 'CSV received amount'
Assert-Equal $exported.'Balance Due (INR)' '0.00' 'CSV balance'
Assert-Equal $exported.'Balance Payment Method' 'UPI' 'CSV settlement method'
Assert-Equal @($bills | Where-Object customerName -eq 'Isolated checkout test' | Where-Object billNo -ge $bill.billNo).Count 1 'Settlement does not create second sale'
Assert-Equal (Api "/api/bills/$($bill.id)" DELETE $null $admin).Status 409 'Settled bill retains audit trail'
$excess = Api /api/bills POST @{items=@(@{productId=$after.id;quantity=($after.stock+1)})}
Assert-Equal $excess.Status 409 'Oversell rejected'
$inventory = (Api /api/products).Data.products | Where-Object id -eq $after.id
Assert-Equal $inventory.stock $after.stock 'Rejected sale leaves stock intact'
'Checkout, replay, split payment, permissions, unknown cost, and stock checks passed.'
