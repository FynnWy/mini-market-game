# AP2 simulation report (production code, economy revision 2)

Production engine, layout 7, `economy: "ap2"`, rollout 2 (8 departments, 15 stands), 50 ms steps.
No mocks: prices, service, purchases (x1) and goal rewards are the shipped code.
Windows are the last five minutes before each checkpoint (or since the previous one).

## Active, goal rewards claimed

| Minute |    Sales |  Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | -------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $908 |     $110 |       $204 |      13 % |       14.0 |            11 (11) |        16 / 57 s |       56 % |        40 % / – |         47 % |               1.1 |        22 % |       40 % |           28 % |        0 |
| 10     |   $3,240 |     $685 |       $564 |       6 % |       16.6 |            27 (27) |        10 / 38 s |       59 % |        58 % / – |         50 % |               1.7 |        15 % |       43 % |           30 % |        0 |
| 20     |   $31.6K |   $1,535 |     $4,430 |       0 % |       32.2 |            77 (77) |         2 / 23 s |       80 % |        57 % / – |         44 % |               2.2 |        24 % |       31 % |            7 % |        0 |
| 30     |  $471.3K |  $124.8K |     $87.3K |       0 % |       34.8 |          163 (163) |          1 / 8 s |       97 % |        75 % / – |         31 % |               0.5 |         3 % |       63 % |            2 % |        0 |
| 60     |  $37.29M |   $1.37M |     $2.63M |       0 % |       44.2 |            79 (79) |         3 / 13 s |      100 % |     25 % / 59 % |         19 % |               0.2 |         0 % |       32 % |           10 % |        0 |
| 120    | $619.18M |   $7.77M |    $20.70M |       1 % |       55.6 |            53 (53) |         4 / 21 s |      100 % |     36 % / 52 % |         22 % |               0.7 |         0 % |       27 % |            9 % |        0 |
| 240    |   $8.64B |  $40.47M |   $138.06M |       0 % |       78.6 |            23 (23) |        13 / 31 s |      100 % |       0 % / 9 % |          9 % |               0.0 |         0 % |       18 % |           10 % |        0 |
| 480    |  $89.41B | $165.47M |   $543.25M |       0 % |       78.0 |            12 (12) |        35 / 54 s |      100 % |       1 % / 8 % |         10 % |               0.0 |         0 % |       21 % |           41 % |        0 |

| Minute |                                                                                                                                                Departments: quality (stage) / sellers per stand / speed |                                                                             Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | --------------------------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                             tomato 3 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 2, marketing 0, expansion 0, extra lanes 0 |     4 |       $36 |               $600 |            $59 / $0 |
| 10     |                                                                                                                                             tomato 9 (1) / 1 / 8, egg 3 (1) / 1 / 1, corn 2 (1) / 1 / 1 |           checkout 2, helpers 1, carts 4, marketing 3, expansion 1, extra lanes 0 |     6 |       $39 |               $600 |            $60 / $0 |
| 20     |                                                  tomato 19 (2) / 2 / 12, egg 3 (1) / 1 / 7, corn 4 (1) / 1 / 2, coffee 10 (2) / 1 / 1, berry 10 (2) / 1 / 8, garden 2 (1) / 1 / 1, bakery 1 (1) / 1 / 1 |           checkout 5, helpers 3, carts 7, marketing 7, expansion 3, extra lanes 0 |    11 |      $157 |             $1,500 |         $283 / $793 |
| 30     |                       tomato 65 (4) / 2 / 12, egg 18 (2) / 1 / 7, corn 41 (3) / 2 / 10, coffee 42 (3) / 1 / 1, berry 41 (3) / 1 / 8, garden 28 (3) / 1 / 1, bakery 48 (3) / 1 / 1, dairy 37 (3) / 1 / 1 |          checkout 5, helpers 4, carts 7, marketing 10, expansion 4, extra lanes 0 |    16 |    $1,656 |             $7,107 |     $4,207 / $29.2K |
| 60     |             tomato 131 (6) / 2 / 12, egg 66 (4) / 1 / 7, corn 114 (6) / 2 / 10, coffee 127 (6) / 4 / 24, berry 118 (6) / 1 / 8, garden 135 (6) / 5 / 28, bakery 120 (6) / 2 / 10, dairy 100 (6) / 1 / 1 |   checkout 6 + 2nd, helpers 6, carts 11, marketing 10, expansion 4, extra lanes 0 |    28 |    $28.6K |            $300.0K |   $110.4K / $297.0K |
| 120    |           tomato 224 (8) / 2 / 12, egg 171 (7) / 4 / 28, corn 178 (7) / 2 / 10, coffee 203 (8) / 4 / 24, berry 192 (7) / 1 / 8, garden 214 (8) / 5 / 28, bakery 203 (8) / 2 / 10, dairy 183 (7) / 1 / 1 |  checkout 7 + 2nd, helpers 10, carts 21, marketing 15, expansion 4, extra lanes 0 |    48 |   $190.8K |             $4.60M |    $943.8K / $4.04M |
| 240    |      tomato 312 (10) / 6 / 40, egg 241 (8) / 4 / 28, corn 262 (9) / 6 / 36, coffee 300 (10) / 4 / 24, berry 268 (9) / 6 / 36, garden 304 (10) / 5 / 28, bakery 282 (9) / 6 / 36, dairy 259 (9) / 3 / 23 | checkout 30 + 2nd, helpers 18, carts 30, marketing 27, expansion 4, extra lanes 2 |    85 |   $851.6K |            $79.34M |    $2.60M / $20.98M |
| 480    | tomato 400 (12) / 6 / 40, egg 340 (10) / 4 / 28, corn 344 (10) / 6 / 36, coffee 376 (11) / 4 / 24, berry 354 (11) / 6 / 36, garden 388 (11) / 5 / 28, bakery 363 (11) / 6 / 36, dairy 351 (11) / 3 / 23 | checkout 30 + 2nd, helpers 20, carts 30, marketing 27, expansion 4, extra lanes 2 |   136 |    $2.71M |           $579.28M |       $475.18M / $0 |

## Active, no department goal rewards

| Minute |    Sales | Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $908 |    $110 |       $204 |      13 % |       14.0 |            11 (11) |        16 / 57 s |       56 % |        40 % / – |         47 % |               1.1 |        22 % |       40 % |           28 % |        0 |
| 10     |   $2,733 |    $210 |       $385 |      10 % |       18.4 |            18 (18) |        13 / 40 s |       64 % |        60 % / – |         54 % |               0.4 |         4 % |       33 % |           34 % |        0 |
| 20     |   $18.0K |    $535 |     $2,113 |       0 % |       26.0 |            45 (45) |         6 / 20 s |       90 % |        57 % / – |         34 % |               1.9 |        22 % |       42 % |            8 % |        0 |
| 30     |  $189.8K |    $810 |     $26.9K |       0 % |       33.8 |          132 (132) |         2 / 10 s |       89 % |        71 % / – |         36 % |               1.3 |        23 % |       58 % |            3 % |        0 |
| 60     |  $18.76M |    $810 |     $1.63M |       0 % |       37.8 |          122 (122) |         0 / 18 s |      100 % |     24 % / 51 % |         30 % |               1.3 |         0 % |       43 % |            6 % |        0 |
| 120    | $404.33M |    $810 |    $12.45M |       0 % |       52.8 |            47 (47) |         7 / 22 s |      100 % |     21 % / 34 % |         26 % |               0.8 |         0 % |       24 % |            7 % |        0 |
| 240    |   $6.52B |    $810 |   $108.10M |       0 % |       81.2 |            25 (25) |        11 / 29 s |      100 % |       0 % / 9 % |          8 % |               0.0 |         0 % |       24 % |            9 % |        0 |
| 480    |  $83.02B |    $810 |   $494.96M |       0 % |       78.6 |            13 (13) |        13 / 73 s |      100 % |       1 % / 8 % |          8 % |               0.0 |         0 % |       27 % |           36 % |        0 |

| Minute |                                                                                                                                                Departments: quality (stage) / sellers per stand / speed |                                                                             Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | --------------------------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                             tomato 3 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 2, marketing 0, expansion 0, extra lanes 0 |     4 |       $36 |               $600 |            $59 / $0 |
| 10     |                                                                                                                                             tomato 6 (1) / 1 / 1, egg 5 (1) / 1 / 1, corn 2 (1) / 1 / 1 |           checkout 2, helpers 1, carts 4, marketing 3, expansion 1, extra lanes 0 |     6 |       $36 |               $600 |             $7 / $0 |
| 20     |                                                                                                 tomato 11 (2) / 2 / 8, egg 5 (1) / 2 / 8, corn 3 (1) / 1 / 6, coffee 8 (1) / 1 / 1, berry 6 (1) / 1 / 1 |           checkout 4, helpers 2, carts 7, marketing 7, expansion 2, extra lanes 0 |    10 |       $90 |             $1,500 |            $38 / $0 |
| 30     |                           tomato 48 (3) / 2 / 8, egg 8 (1) / 2 / 8, corn 28 (3) / 1 / 6, coffee 26 (3) / 1 / 5, berry 28 (3) / 1 / 1, garden 7 (1) / 1 / 1, bakery 30 (3) / 1 / 1, dairy 21 (2) / 1 / 1 |           checkout 5, helpers 3, carts 7, marketing 8, expansion 4, extra lanes 0 |    14 |      $979 |             $2,999 |       $539 / $11.2K |
| 60     |                   tomato 116 (6) / 2 / 8, egg 51 (4) / 2 / 8, corn 93 (5) / 1 / 6, coffee 102 (6) / 5 / 28, berry 103 (6) / 1 / 1, garden 115 (6) / 1 / 1, bakery 107 (6) / 1 / 1, dairy 95 (5) / 1 / 1 |    checkout 6 + 2nd, helpers 5, carts 10, marketing 8, expansion 4, extra lanes 0 |    24 |    $25.6K |            $450.0K |   $242.6K / $365.9K |
| 120    |              tomato 206 (8) / 2 / 8, egg 150 (7) / 2 / 8, corn 174 (7) / 1 / 6, coffee 196 (7) / 5 / 28, berry 177 (7) / 1 / 1, garden 201 (8) / 3 / 23, bakery 188 (7) / 3 / 23, dairy 169 (7) / 1 / 1 |   checkout 8 + 2nd, helpers 9, carts 19, marketing 13, expansion 4, extra lanes 0 |    43 |   $141.7K |             $2.74M |    $465.1K / $1.56M |
| 240    |        tomato 301 (10) / 6 / 40, egg 227 (8) / 6 / 36, corn 254 (9) / 4 / 27, coffee 283 (9) / 5 / 28, berry 254 (9) / 6 / 36, garden 293 (9) / 6 / 40, bakery 272 (9) / 3 / 23, dairy 253 (9) / 6 / 36 | checkout 30 + 2nd, helpers 16, carts 30, marketing 30, expansion 4, extra lanes 2 |    79 |   $508.7K |            $33.56M |    $1.70M / $76.79M |
| 480    | tomato 398 (11) / 6 / 40, egg 339 (10) / 6 / 36, corn 346 (10) / 4 / 27, coffee 372 (11) / 5 / 28, berry 348 (10) / 6 / 36, garden 384 (11) / 6 / 40, bakery 361 (11) / 3 / 23, dairy 350 (11) / 6 / 36 | checkout 30 + 2nd, helpers 20, carts 30, marketing 30, expansion 4, extra lanes 2 |   133 |    $2.69M |           $463.26M |  $191.34M / $94.27M |

## Automation, goal rewards claimed

| Minute |    Sales |  Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | -------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $878 |      $60 |       $188 |      16 % |       14.0 |            10 (10) |        24 / 65 s |       46 % |        41 % / – |         46 % |               1.3 |        27 % |       49 % |           25 % |        0 |
| 10     |   $2,146 |     $610 |       $364 |       0 % |       12.6 |            21 (21) |        13 / 43 s |       53 % |        53 % / – |         38 % |               2.1 |        36 % |       53 % |            6 % |        0 |
| 20     |   $13.1K |   $1,285 |     $1,661 |       0 % |       23.0 |            33 (33) |         9 / 22 s |       81 % |        63 % / – |         36 % |               2.2 |        26 % |       43 % |            0 % |        0 |
| 30     |  $163.3K |   $26.8K |     $30.1K |       0 % |       32.6 |          182 (182) |         0 / 14 s |       99 % |        64 % / – |         35 % |               0.8 |         9 % |       56 % |            5 % |        0 |
| 60     |  $22.99M |   $1.37M |     $2.04M |       0 % |       41.4 |          117 (117) |         1 / 21 s |      100 % |     23 % / 53 % |         19 % |               1.2 |         0 % |       35 % |            3 % |        0 |
| 120    | $486.95M |   $7.77M |    $15.07M |       0 % |       54.2 |            54 (54) |         6 / 20 s |      100 % |     31 % / 53 % |         22 % |               1.1 |         0 % |       26 % |            3 % |        0 |
| 240    |   $7.25B |  $40.47M |   $107.63M |       0 % |       76.2 |            27 (27) |        10 / 24 s |      100 % |       1 % / 7 % |         10 % |               0.0 |         0 % |       19 % |            3 % |        0 |
| 480    |  $81.20B | $165.47M |   $475.95M |       0 % |       77.0 |            10 (10) |        29 / 45 s |      100 % |      0 % / 10 % |         10 % |               0.0 |         0 % |       20 % |            1 % |        0 |

| Minute |                                                                                                                                                Departments: quality (stage) / sellers per stand / speed |                                                                             Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | --------------------------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                             tomato 3 (1) / 1 / 2, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 0, carts 2, marketing 0, expansion 0, extra lanes 0 |     4 |       $36 |               $600 |           $144 / $0 |
| 10     |                                                                                                                                             tomato 5 (1) / 1 / 6, egg 3 (1) / 1 / 4, corn 2 (1) / 1 / 4 |           checkout 1, helpers 1, carts 2, marketing 0, expansion 1, extra lanes 0 |     6 |       $36 |               $600 |            $10 / $0 |
| 20     |                                                                                                tomato 10 (2) / 2 / 10, egg 3 (1) / 2 / 8, corn 5 (1) / 1 / 8, coffee 1 (1) / 1 / 1, berry 1 (1) / 1 / 1 |           checkout 3, helpers 2, carts 6, marketing 4, expansion 2, extra lanes 0 |     9 |       $84 |             $1,500 |           $346 / $0 |
| 30     |                        tomato 42 (3) / 2 / 12, egg 13 (2) / 2 / 8, corn 33 (3) / 1 / 8, coffee 26 (3) / 1 / 1, berry 31 (3) / 1 / 1, garden 12 (2) / 1 / 1, bakery 20 (2) / 1 / 1, dairy 25 (3) / 1 / 1 |           checkout 5, helpers 3, carts 7, marketing 9, expansion 4, extra lanes 0 |    14 |      $784 |             $2,644 |       $674 / $8,569 |
| 60     |               tomato 136 (6) / 2 / 12, egg 59 (4) / 2 / 8, corn 102 (6) / 1 / 8, coffee 108 (6) / 5 / 24, berry 101 (6) / 1 / 1, garden 120 (6) / 5 / 24, bakery 114 (6) / 4 / 28, dairy 75 (5) / 1 / 1 |    checkout 6 + 2nd, helpers 6, carts 11, marketing 9, expansion 4, extra lanes 0 |    26 |    $27.2K |            $450.0K |   $164.7K / $322.3K |
| 120    |             tomato 211 (8) / 2 / 12, egg 157 (7) / 2 / 8, corn 179 (7) / 1 / 8, coffee 197 (7) / 5 / 24, berry 188 (7) / 1 / 1, garden 202 (8) / 5 / 24, bakery 200 (8) / 4 / 28, dairy 179 (7) / 1 / 1 |  checkout 7 + 2nd, helpers 10, carts 20, marketing 14, expansion 4, extra lanes 0 |    46 |   $188.0K |             $4.37M |     $49.9K / $3.19M |
| 240    |        tomato 304 (10) / 6 / 40, egg 236 (8) / 6 / 36, corn 257 (9) / 6 / 36, coffee 289 (9) / 5 / 24, berry 266 (9) / 2 / 12, garden 299 (9) / 5 / 24, bakery 279 (9) / 4 / 28, dairy 250 (9) / 6 / 36 | checkout 30 + 2nd, helpers 17, carts 30, marketing 25, expansion 4, extra lanes 1 |    82 |   $521.6K |            $35.13M |  $21.40M / $143.69M |
| 480    | tomato 397 (11) / 6 / 40, egg 337 (10) / 6 / 36, corn 341 (10) / 6 / 36, coffee 370 (11) / 5 / 24, berry 348 (10) / 2 / 12, garden 388 (11) / 5 / 24, bakery 358 (11) / 4 / 28, dairy 351 (11) / 6 / 36 | checkout 30 + 2nd, helpers 20, carts 30, marketing 25, expansion 4, extra lanes 2 |   133 |    $2.67M |           $449.93M |  $201.34M / $69.37M |

## AP3C demand and capacity (docs/AP3C_GROWING_DEMAND.md §9)

### Active, goal rewards claimed

| Minute | Orders/min | Items/min | Items/order | Demand D | Cars/min | Missed | Free bays | Lanes open | Lanes busy | Lane idle, line waiting |                   Limiting stage (share of seconds) |
| ------ | ---------: | --------: | ----------: | -------: | -------: | -----: | --------: | ---------: | ---------: | ----------------------: | --------------------------------------------------: |
| 5      |       14.0 |        23 |         1.6 |       20 |       20 |   22 % |      11 % |        1.0 |       52 % |                     6 % | supply 35 %, stands 32 %, parking 23 %, demand 10 % |
| 10     |       16.6 |        35 |         2.1 |       23 |       23 |   23 % |       8 % |        1.0 |       72 % |                     2 % | parking 40 %, stands 22 %, supply 20 %, demand 17 % |
| 20     |       32.2 |        96 |         3.0 |       33 |       33 |   12 % |       4 % |        1.0 |       77 % |                     3 % | parking 48 %, demand 26 %, supply 14 %, stands 12 % |
| 30     |       34.8 |       132 |         3.8 |       44 |       44 |   30 % |       1 % |        1.0 |       94 % |                     1 % |                         parking 75 %, checkout 25 % |
| 60     |       44.2 |       210 |         4.8 |       47 |       47 |   15 % |       3 % |        2.0 |       56 % |                     8 % |                                       parking 100 % |
| 120    |       55.6 |       286 |         5.1 |       58 |       58 |   12 % |       3 % |        2.0 |       60 % |                    12 % |                                       parking 100 % |
| 240    |       78.6 |       457 |         5.8 |       83 |       83 |   12 % |       5 % |        4.0 |       19 % |                    18 % |                                       parking 100 % |
| 480    |       78.0 |       487 |         6.2 |       86 |       86 |   15 % |       4 % |        4.0 |       16 % |                    17 % |                                       parking 100 % |

### Active, no department goal rewards

| Minute | Orders/min | Items/min | Items/order | Demand D | Cars/min | Missed | Free bays | Lanes open | Lanes busy | Lane idle, line waiting |                   Limiting stage (share of seconds) |
| ------ | ---------: | --------: | ----------: | -------: | -------: | -----: | --------: | ---------: | ---------: | ----------------------: | --------------------------------------------------: |
| 5      |       14.0 |        23 |         1.6 |       20 |       20 |   22 % |      11 % |        1.0 |       52 % |                     6 % | supply 35 %, stands 32 %, parking 23 %, demand 10 % |
| 10     |       18.4 |        34 |         1.9 |       22 |       22 |   12 % |       9 % |        1.0 |       73 % |                     1 % |               parking 72 %, demand 19 %, supply 9 % |
| 20     |       26.0 |        70 |         2.7 |       29 |       29 |   19 % |       5 % |        1.0 |       75 % |                     1 % | supply 38 %, parking 36 %, demand 15 %, stands 11 % |
| 30     |       33.8 |       128 |         3.8 |       40 |       40 |   24 % |       2 % |        1.0 |       89 % |                     2 % |                                       parking 100 % |
| 60     |       37.8 |       179 |         4.7 |       43 |       43 |   21 % |       3 % |        2.0 |       52 % |                     9 % |                            parking 95 %, stands 5 % |
| 120    |       52.8 |       266 |         5.0 |       54 |       54 |   11 % |       3 % |        2.0 |       48 % |                    13 % |                                       parking 100 % |
| 240    |       81.2 |       471 |         5.8 |       88 |       88 |   15 % |       4 % |        4.0 |       17 % |                    16 % |                                       parking 100 % |
| 480    |       78.6 |       490 |         6.2 |       91 |       91 |   18 % |       4 % |        4.0 |       17 % |                    18 % |                                       parking 100 % |

### Automation, goal rewards claimed

| Minute | Orders/min | Items/min | Items/order | Demand D | Cars/min | Missed | Free bays | Lanes open | Lanes busy | Lane idle, line waiting |                   Limiting stage (share of seconds) |
| ------ | ---------: | --------: | ----------: | -------: | -------: | -----: | --------: | ---------: | ---------: | ----------------------: | --------------------------------------------------: |
| 5      |       14.0 |        22 |         1.6 |       20 |       20 |   22 % |      10 % |        1.0 |       51 % |                     5 % | stands 41 %, parking 25 %, supply 24 %, demand 10 % |
| 10     |       12.6 |        24 |         1.9 |       21 |       21 |   36 % |       5 % |        1.0 |       65 % |                     0 % |              stands 64 %, supply 24 %, parking 11 % |
| 20     |       23.0 |        57 |         2.5 |       28 |       28 |   22 % |       4 % |        1.0 |       79 % |                     1 % |              stands 42 %, parking 35 %, supply 22 % |
| 30     |       32.6 |       120 |         3.7 |       41 |       41 |   26 % |       2 % |        1.0 |       86 % |                     2 % |                         parking 84 %, checkout 16 % |
| 60     |       41.4 |       193 |         4.7 |       45 |       45 |   17 % |       3 % |        2.0 |       53 % |                    10 % |                                       parking 100 % |
| 120    |       54.2 |       276 |         5.1 |       56 |       56 |   12 % |       3 % |        2.0 |       60 % |                    10 % |                                       parking 100 % |
| 240    |       76.2 |       440 |         5.8 |       79 |       79 |   11 % |       5 % |        3.0 |       22 % |                    22 % |                                       parking 100 % |
| 480    |       77.0 |       480 |         6.2 |       81 |       81 |   13 % |       4 % |        4.0 |       17 % |                    19 % |                                       parking 100 % |

### Store capacity purchases (active run, rewards claimed)

| Purchase      | Level | Bought |   Price | Income/min then | Price ÷ income/min |
| ------------- | ----: | -----: | ------: | --------------: | -----------------: |
| cashier       |     1 |   1:27 |    $150 |            $219 |           0.68 min |
| carts         |     1 |   2:31 |     $70 |            $172 |           0.41 min |
| carts         |     2 |   3:00 |    $102 |            $161 |           0.63 min |
| carts         |     3 |   6:03 |    $148 |            $216 |           0.69 min |
| carts         |     4 |   6:43 |    $214 |            $334 |           0.64 min |
| customers     |     1 |   7:14 |     $80 |            $350 |           0.23 min |
| customers     |     2 |   7:30 |    $116 |            $379 |           0.31 min |
| customers     |     3 |   7:51 |    $169 |            $428 |           0.39 min |
| cashier       |     2 |   8:27 |    $225 |            $405 |           0.56 min |
| carts         |     5 |  11:46 |    $310 |            $880 |           0.35 min |
| cashier       |     3 |  12:07 |    $338 |            $872 |           0.39 min |
| carts         |     6 |  14:58 |    $449 |          $1,890 |           0.24 min |
| cashier       |     4 |  15:11 |    $507 |          $2,194 |           0.23 min |
| customers     |     4 |  15:17 |    $244 |          $2,194 |           0.11 min |
| customers     |     5 |  15:18 |    $354 |          $2,194 |           0.16 min |
| customers     |     6 |  15:31 |    $513 |          $2,891 |           0.18 min |
| carts         |     7 |  16:01 |    $651 |          $2,939 |           0.22 min |
| cashier       |     5 |  16:32 |    $760 |          $2,272 |           0.33 min |
| customers     |     7 |  18:59 |    $744 |          $5,178 |           0.14 min |
| customers     |     8 |  22:48 |  $1,079 |          $20.1K |           0.05 min |
| customers     |     9 |  22:55 |  $1,564 |          $20.4K |           0.08 min |
| customers     |    10 |  23:01 |  $2,267 |          $22.7K |           0.10 min |
| carts         |     8 |  39:26 | $128.1K |         $415.1K |           0.31 min |
| cashier       |     6 |  40:22 | $128.1K |         $340.3K |           0.38 min |
| carts         |     9 |  42:49 | $233.7K |         $672.5K |           0.35 min |
| secondCashier |     1 |  43:59 | $384.3K |          $1.21M |           0.32 min |
| carts         |    10 |  47:11 | $426.2K |          $1.18M |           0.36 min |
| carts         |    11 |  54:26 | $777.4K |          $2.19M |           0.35 min |
| carts         |    12 | 1:05 h |  $1.20M |          $2.74M |           0.44 min |
| carts         |    13 | 1:10 h |  $1.55M |          $4.73M |           0.33 min |
| carts         |    14 | 1:14 h |  $2.01M |          $5.49M |           0.37 min |
| cashier       |     7 | 1:15 h | $575.6K |          $6.51M |           0.09 min |
| carts         |    15 | 1:16 h |  $2.60M |          $6.47M |           0.40 min |
| carts         |    16 | 1:22 h |  $3.37M |          $6.71M |           0.50 min |
| customers     |    11 | 1:22 h | $128.1K |          $6.99M |           0.02 min |
| customers     |    12 | 1:22 h | $575.6K |          $6.99M |           0.08 min |
| customers     |    13 | 1:22 h |  $1.55M |          $7.29M |           0.21 min |
| customers     |    14 | 1:22 h |  $2.01M |          $7.15M |           0.28 min |
| customers     |    15 | 1:23 h |  $2.60M |          $7.27M |           0.36 min |
| carts         |    17 | 1:28 h |  $4.37M |          $7.67M |           0.57 min |
| carts         |    18 | 1:34 h |  $5.66M |          $9.01M |           0.63 min |
| carts         |    19 | 1:46 h |  $7.33M |         $12.10M |           0.61 min |
| carts         |    20 | 1:50 h |  $9.50M |         $14.69M |           0.65 min |
| carts         |    21 | 1:56 h | $10.76M |         $21.08M |           0.51 min |
| carts         |    22 | 2:00 h | $12.20M |         $20.05M |           0.61 min |
| cashier       |     8 | 2:03 h |  $1.55M |         $22.71M |           0.07 min |
| cashier       |     9 | 2:03 h |  $2.01M |         $22.71M |           0.09 min |
| cashier       |    10 | 2:03 h |  $2.60M |         $22.71M |           0.11 min |
| carts         |    23 | 2:05 h | $13.82M |         $23.02M |           0.60 min |
| customers     |    16 | 2:10 h |  $3.37M |         $24.81M |           0.14 min |
| customers     |    17 | 2:11 h |  $4.37M |         $26.41M |           0.17 min |
| customers     |    18 | 2:11 h |  $5.66M |         $26.58M |           0.21 min |
| customers     |    19 | 2:11 h |  $7.33M |         $24.90M |           0.29 min |
| customers     |    20 | 2:11 h |  $9.50M |         $28.28M |           0.34 min |
| carts         |    24 | 2:12 h | $15.66M |         $25.82M |           0.61 min |
| carts         |    25 | 2:18 h | $17.74M |         $24.77M |           0.72 min |
| carts         |    26 | 2:26 h | $20.10M |         $29.64M |           0.68 min |
| carts         |    27 | 2:31 h | $22.78M |         $32.47M |           0.70 min |
| carts         |    28 | 2:37 h | $25.81M |         $39.67M |           0.65 min |
| carts         |    29 | 2:43 h | $29.24M |         $46.36M |           0.63 min |
| customers     |    21 | 2:49 h | $10.76M |         $49.47M |           0.22 min |
| customers     |    22 | 2:49 h | $12.20M |         $49.47M |           0.25 min |
| customers     |    23 | 2:50 h | $13.82M |         $50.71M |           0.27 min |
| carts         |    30 | 2:50 h | $33.13M |         $50.36M |           0.66 min |
| cashier       |    11 | 2:50 h |  $3.37M |         $50.36M |           0.07 min |
| cashier       |    12 | 2:50 h |  $4.37M |         $50.57M |           0.09 min |
| cashier       |    13 | 2:50 h |  $5.66M |         $50.57M |           0.11 min |
| cashier       |    14 | 2:50 h |  $7.33M |         $50.57M |           0.14 min |
| cashier       |    15 | 2:51 h |  $9.50M |         $49.54M |           0.19 min |
| cashier       |    16 | 2:51 h | $10.76M |         $51.42M |           0.21 min |
| cashier       |    17 | 2:51 h | $12.20M |         $52.72M |           0.23 min |
| cashier       |    18 | 2:51 h | $13.82M |         $51.56M |           0.27 min |
| cashier       |    19 | 2:52 h | $15.66M |         $59.60M |           0.26 min |
| checkoutLane  |     3 | 2:52 h | $16.97M |         $55.05M |           0.31 min |
| cashier       |    20 | 2:52 h | $17.74M |         $54.32M |           0.33 min |
| cashier       |    21 | 2:53 h | $20.10M |         $48.14M |           0.42 min |
| cashier       |    22 | 2:53 h | $22.78M |         $55.41M |           0.41 min |
| customers     |    24 | 2:54 h | $15.66M |         $52.15M |           0.30 min |
| customers     |    25 | 2:54 h | $17.74M |         $57.24M |           0.31 min |
| customers     |    26 | 2:54 h | $20.10M |         $59.59M |           0.34 min |
| customers     |    27 | 2:55 h | $22.78M |         $58.73M |           0.39 min |
| cashier       |    23 | 2:56 h | $25.81M |         $55.05M |           0.47 min |
| cashier       |    24 | 2:56 h | $29.24M |         $59.26M |           0.49 min |
| cashier       |    25 | 2:57 h | $33.13M |         $53.49M |           0.62 min |
| cashier       |    26 | 2:58 h | $37.54M |         $60.95M |           0.62 min |
| cashier       |    27 | 3:01 h | $42.53M |         $65.12M |           0.65 min |
| cashier       |    28 | 3:06 h | $48.19M |         $81.39M |           0.59 min |
| cashier       |    29 | 3:14 h | $54.61M |         $76.16M |           0.72 min |
| cashier       |    30 | 3:20 h | $61.87M |         $79.91M |           0.77 min |
| checkoutLane  |     4 | 3:38 h | $77.42M |        $109.88M |           0.70 min |

## Goal rewards (D11): with and without claiming the department goals

| Goal                   | Reached (no department rewards) | Income/min then |   Reward | Reward ÷ income/min | Reached (rewards claimed) |   Earlier by | Reward ÷ income/min when claimed |
| ---------------------- | ------------------------------: | --------------: | -------: | ------------------: | ------------------------: | -----------: | -------------------------------: |
| orders-100             |                            6:43 |            $371 |     $500 |             1.3 min |                      6:43 |   0 % (0:00) |                          1.3 min |
| ap2-quality-10         |                           13:22 |            $869 |     $500 |             0.6 min |                     12:20 |   8 % (1:02) |                          0.6 min |
| full-market            |                           24:26 |          $10.1K |   $25.0K |             2.5 min |                     21:48 |  11 % (2:38) |                          2.7 min |
| ap2-quality-50         |                           31:32 |          $54.5K |   $33.0K |             0.6 min |                     27:21 |  13 % (4:11) |                          0.6 min |
| made-here              |                           30:40 |          $46.2K |   $65.0K |             1.4 min |                     27:16 |  11 % (3:24) |                          1.1 min |
| ap2-every-stage-3      |                           42:46 |         $253.5K |   $70.0K |             0.3 min |                     30:01 | 30 % (12:45) |                          0.8 min |
| ap2-earned-1000000     |                           38:45 |         $159.4K |  $125.0K |             0.8 min |                     33:43 |  13 % (5:02) |                          0.7 min |
| ap2-orders-1000        |                           38:15 |         $161.6K |  $190.0K |             1.2 min |                     37:00 |   3 % (1:15) |                          0.8 min |
| ap2-two-lanes          |                           53:33 |          $1.35M |  $330.0K |             0.2 min |                     43:59 |  18 % (9:34) |                          0.2 min |
| ap2-full-team          |                          2:58 h |         $36.81M |  $200.0K |             0.0 min |                    2:50 h |   4 % (7:46) |                          0.0 min |
| ap2-quality-100        |                           48:44 |         $592.1K |  $530.0K |             0.9 min |                     42:48 |  12 % (5:56) |                          0.8 min |
| ap2-every-stage-6      |                          1:17 h |          $3.01M |   $1.90M |             0.6 min |                    1:05 h | 16 % (12:22) |                          0.7 min |
| ap2-earned-100000000   |                          1:26 h |          $5.27M |   $4.50M |             0.9 min |                    1:16 h |  12 % (9:56) |                          0.7 min |
| ap2-orders-5000        |                          2:09 h |         $18.83M |  $12.50M |             0.7 min |                    2:00 h |   6 % (8:08) |                          0.6 min |
| ap2-quality-250        |                          2:47 h |         $29.15M |  $20.00M |             0.7 min |                    2:28 h | 11 % (18:50) |                          0.6 min |
| ap2-earned-10000000000 |                          4:25 h |        $176.04M | $125.00M |             0.7 min |                    4:08 h |  6 % (17:11) |                          0.8 min |
| ap2-quality-500        |                               – |               – | $300.00M |                   – |                         – |            – |                                – |

| Booked sales reached | Rewards claimed | No department rewards | Time saved |
| -------------------- | --------------: | --------------------: | ---------: |
| $10.0K               |           15:08 |                 16:23 |        8 % |
| $100.0K              |           24:03 |                 27:30 |       13 % |
| $1.00M               |           33:43 |                 38:45 |       13 % |
| $10.00M              |           47:53 |                 54:35 |       12 % |
| $100.00M             |          1:16 h |                1:26 h |       12 % |
| $1.00B               |          2:16 h |                2:29 h |        9 % |
| $10.00B              |          4:08 h |                4:25 h |        6 % |

| Minute | Sales, rewards claimed | Sales, no department rewards | Ratio | Rewards ÷ sales |
| ------ | ---------------------: | ---------------------------: | ----: | --------------: |
| 5      |                   $908 |                         $908 |  1.00 |            12 % |
| 10     |                 $3,240 |                       $2,733 |  1.19 |            21 % |
| 20     |                 $31.6K |                       $18.0K |  1.76 |             5 % |
| 30     |                $471.3K |                      $189.8K |  2.48 |            26 % |
| 60     |                $37.29M |                      $18.76M |  1.99 |             4 % |
| 120    |               $619.18M |                     $404.33M |  1.53 |             1 % |
| 240    |                 $8.64B |                       $6.52B |  1.32 |             0 % |
| 480    |                $89.41B |                      $83.02B |  1.08 |             0 % |

## Stage reached (first time)

| Run                                | Department |   q10 |   q25 |   q50 |    q75 |   q100 |   q150 |   q200 |   q250 |   q300 |
| ---------------------------------- | ---------: | ----: | ----: | ----: | -----: | -----: | -----: | -----: | -----: | -----: |
| Active, goal rewards claimed       |     tomato | 12:20 | 21:52 | 27:21 |  36:34 |  42:48 | 1:08 h | 1:39 h | 2:28 h | 3:37 h |
| Active, goal rewards claimed       |        egg | 21:52 | 30:01 | 46:23 | 1:00 h | 1:05 h | 1:34 h | 2:35 h | 4:13 h | 5:31 h |
| Active, goal rewards claimed       |       corn | 20:42 | 21:52 | 33:43 |  45:58 |  55:23 | 1:26 h | 2:27 h | 3:31 h | 5:12 h |
| Active, goal rewards claimed       |     coffee | 19:08 | 24:52 | 31:29 |  41:32 |  48:56 | 1:13 h | 1:50 h | 2:58 h | 3:59 h |
| Active, goal rewards claimed       |      berry | 18:37 | 23:41 | 33:33 |  45:33 |  49:20 | 1:21 h | 2:09 h | 3:20 h | 5:02 h |
| Active, goal rewards claimed       |     garden | 29:30 | 29:42 | 32:06 |  37:33 |  43:07 | 1:08 h | 1:49 h | 2:38 h | 3:51 h |
| Active, goal rewards claimed       |     bakery | 24:42 | 26:31 | 30:02 |  43:07 |  46:52 | 1:13 h | 1:53 h | 3:00 h | 4:19 h |
| Active, goal rewards claimed       |      dairy | 23:49 | 25:14 | 35:19 |  48:43 |  55:33 | 1:33 h | 2:23 h | 3:35 h | 5:16 h |
| Active, no department goal rewards |     tomato | 13:22 | 23:39 | 31:32 |  39:18 |  48:44 | 1:13 h | 1:53 h | 2:47 h | 3:54 h |
| Active, no department goal rewards |        egg | 30:00 | 42:46 | 57:40 | 1:09 h | 1:17 h | 1:42 h | 3:04 h | 4:26 h | 5:57 h |
| Active, no department goal rewards |       corn | 24:07 | 27:12 | 41:20 |  52:15 | 1:03 h | 1:37 h | 2:38 h | 3:46 h | 5:25 h |
| Active, no department goal rewards |     coffee | 21:15 | 27:22 | 37:15 |  47:47 |  53:16 | 1:27 h | 2:03 h | 3:17 h | 4:24 h |
| Active, no department goal rewards |      berry | 21:11 | 26:54 | 37:43 |  49:38 |  58:56 | 1:33 h | 2:23 h | 3:39 h | 5:30 h |
| Active, no department goal rewards |     garden | 30:16 | 32:53 | 35:21 |  43:06 |  52:37 | 1:20 h | 1:58 h | 2:55 h | 4:04 h |
| Active, no department goal rewards |     bakery | 25:35 | 29:34 | 34:57 |  49:05 |  57:22 | 1:24 h | 2:07 h | 3:09 h | 4:36 h |
| Active, no department goal rewards |      dairy | 28:01 | 32:47 | 41:06 |  52:00 | 1:06 h | 1:40 h | 2:33 h | 3:58 h | 5:32 h |
| Automation, goal rewards claimed   |     tomato | 16:22 | 25:18 | 30:36 |  36:42 |  49:09 | 1:13 h | 1:50 h | 2:41 h | 3:45 h |
| Automation, goal rewards claimed   |        egg | 29:53 | 40:13 | 49:52 | 1:00 h | 1:08 h | 1:39 h | 2:26 h | 4:23 h | 5:44 h |
| Automation, goal rewards claimed   |       corn | 26:26 | 27:29 | 40:19 |  51:07 |  56:17 | 1:35 h | 2:30 h | 3:41 h | 5:25 h |
| Automation, goal rewards claimed   |     coffee | 23:32 | 27:59 | 34:23 |  44:17 |  54:11 | 1:19 h | 2:00 h | 3:06 h | 4:11 h |
| Automation, goal rewards claimed   |      berry | 23:22 | 26:42 | 33:14 |  48:39 |  53:01 | 1:26 h | 2:15 h | 3:24 h | 5:11 h |
| Automation, goal rewards claimed   |     garden | 29:49 | 33:14 | 34:14 |  40:14 |  47:41 | 1:12 h | 1:49 h | 2:50 h | 4:00 h |
| Automation, goal rewards claimed   |     bakery | 29:17 | 30:39 | 37:29 |  45:41 |  56:35 | 1:22 h | 1:59 h | 3:09 h | 4:36 h |
| Automation, goal rewards claimed   |      dairy | 28:03 | 29:00 | 38:12 |  58:56 | 1:06 h | 1:32 h | 2:25 h | 3:44 h | 5:32 h |

## Active work: one frozen market, next five minutes, no purchases

| Frozen market (automation run) | Staff only: orders · basket + tips · walkouts | Player helps at till or stand | Throughput gain | Revenue gain |   Player stays at checkout 1 | Throughput gain | Revenue gain | Active player (supply and help) | Throughput gain | Revenue gain |
| ------------------------------ | --------------------------------------------: | ----------------------------: | --------------: | -----------: | ---------------------------: | --------------: | -----------: | ------------------------------: | --------------: | -----------: |
| minute 20                      |                         137 · $10.3K + $0 · 0 |     161 · $11.9K + $2,893 · 0 |            15 % |         43 % |    156 · $12.1K + $5,286 · 0 |            17 % |         68 % |       151 · $11.2K + $1,028 · 0 |             8 % |         18 % |
| minute 60                      |                        214 · $11.75M + $0 · 0 |   220 · $12.18M + $489.0K · 0 |             4 % |          8 % |   219 · $12.12M + $2.21M · 0 |             3 % |         22 % |     222 · $12.31M + $369.7K · 0 |             5 % |          8 % |
| minute 240                     |                       380 · $562.57M + $0 · 0 |  383 · $563.36M + $364.1K · 0 |             0 % |          0 % | 382 · $561.54M + $55.98M · 0 |             0 % |         10 % |         385 · $567.85M + $0 · 0 |             1 % |          1 % |
| minute 480                     |                         372 · $2.41B + $0 · 0 |         379 · $2.46B + $0 · 0 |             2 % |          2 % |  374 · $2.43B + $182.10M · 0 |             1 % |          8 % |           377 · $2.45B + $0 · 0 |             2 % |          2 % |

Throughput gain compares basket value (orders × prices, no tips); revenue gain adds the personal-service tip.

## AP1 baseline (Premium brand, same layout, tests/sim/marketBot.ts)

| Minute |  Earned | Income/min (since last) | Orders | Purchases | Brand level |
| ------ | ------: | ----------------------: | -----: | --------: | ----------: |
| 5      |    $935 |                    $187 |     64 |        12 |           0 |
| 10     |  $3,053 |                    $424 |    150 |        14 |           0 |
| 20     |  $15.8K |                  $1,273 |    377 |        51 |           2 |
| 30     |  $1.54M |                 $152.9K |    703 |       135 |          14 |
| 60     | $17.69T |                $589.65B |   2090 |       118 |          49 |

## Money safety

| Run                                |      At |  Earned | Peak cash or vault | Top item price | Dearest next level |
| ---------------------------------- | ------: | ------: | -----------------: | -------------: | -----------------: |
| Active, goal rewards claimed       | 480 min | $89.57B |           $580.27M |         $2.71M |           $579.28M |
| Active, no department goal rewards | 480 min | $83.02B |           $643.38M |         $2.69M |           $463.26M |
| Automation, goal rewards claimed   | 480 min | $81.37B |           $730.82M |         $2.67M |           $449.93M |

At the quality cap (500) the dearest item is $29.73M, a full six-item basket $178.36M (with tip $267.54M), and the last quality level $13.16B. The ledger limit is $9007.20T.
